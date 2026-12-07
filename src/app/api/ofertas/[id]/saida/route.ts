import { sql } from "drizzle-orm";
import { db, schema } from "../../../../../db";
import { erroContrato, falha, uuid, validar } from "../../../../../modules/contratos";
import { obterContextoOferta, podeComprar } from "../../../../../modules/ofertas";
import { ofertaVisivel } from "../../../../../modules/precos";
import { cabecalhosErroHttp, chaveRequisicao, limitar } from "../../../../../modules/seguranca/rate-limit";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

function dataCivil(agora: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: process.env.APP_TIMEZONE ?? "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(agora);
  const parte = (tipo: string) => parts.find((value) => value.type === tipo)?.value;
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    limitar.saidaOferta(chaveRequisicao(request.headers));
    const id = validar(uuid, (await params).id);
    if (new URL(request.url).search) falha("ENTRADA_INVALIDA");
    const agora = new Date();
    const contexto = await obterContextoOferta(id);
    // Não revelar existência de oferta inativa/não elegível: mesma resposta
    // (404) para inexistente, não visível, inativa ou sem link válido.
    if (!contexto || !await ofertaVisivel(db, contexto, agora)) falha("NAO_ENCONTRADO");
    if (contexto.oferta.status !== "active" || !contexto.loja.isActive) falha("NAO_ENCONTRADO");
    if (!podeComprar(contexto)) falha("NAO_ENCONTRADO");
    if (process.env.ENABLE_CLICK_METRICS === "true" && !/prefetch/i.test(`${request.headers.get("purpose")} ${request.headers.get("sec-purpose")}`)) {
      const counts = schema.offerClickCounts;
      try {
        await db.insert(counts).values({ offerId: id, day: dataCivil(agora), total: 1n }).onConflictDoUpdate({
          target: [counts.offerId, counts.day], set: { total: sql`${counts.total} + 1`, updatedAt: agora },
        });
      } catch { /* A medição é opcional e não altera o destino validado. */ }
    }
    return new Response(null, { status: 302, headers: { ...noStore, Location: contexto.oferta.affiliateUrl } });
  } catch (error) {
    const e = erroContrato(error);
    return Response.json({ error: e.toJSON() }, { status: e.status, headers: cabecalhosErroHttp(error) });
  }
}
