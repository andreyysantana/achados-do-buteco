import "server-only";
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../../db";
import { offers, priceObservations, products, productVariants, stores } from "../../db/schema";
import { falha } from "../contratos";
import { coletarExtracao, normalizarUrlColeta, type PoliticaColeta } from "../importacao";
import { textoEditorial } from "../importacao/contratos";
import { dispararAlertas } from "../membros/alertas";
import { contextoOfertas, type ContextoOferta } from "../ofertas";
import { fonteComparavel } from "./politica";
import { aVista, horaMs } from "./veredito";

const minuto = 60_000;
const lock = 604251721;
const chavePonto = [priceObservations.offerId, priceObservations.sourceReference, priceObservations.sourceRecordId];
type Ponto = Pick<typeof priceObservations.$inferInsert, "availability" | "installments"> & { centavos?: number };
type Config = { intervaloMinutos: number; concorrencia: number };

export function planejarColeta({ oferta, loja, produto, variante }: ContextoOferta, intervaloMinutos: number) {
  const fonte = fonteComparavel(loja.pricePolicy);
  const sku = textoEditorial(200).safeParse(variante.attributes?.sku);
  const listingId = oferta.listingId;
  if (!fonte?.coleta || !sku.success || !listingId || !/^[a-z\d._~-]+$/i.test(listingId) || [".", ".."].includes(listingId) ||
    !loja.isActive || produto.status !== "published" || oferta.status !== "active") return null;
  const politica: PoliticaColeta = { isActive: loja.isActive, allowedHosts: loja.urlRules?.allowedHosts, perfil: fonte.coleta };
  try {
    const url = normalizarUrlColeta(fonte.coleta.urlTemplate.replace("{listing_id}", encodeURIComponent(listingId)), politica);
    return { fonte, politica, url, sku: sku.data, vendedor: oferta.seller, cadenciaMs: Math.max(intervaloMinutos * minuto, fonte.frequenciaHoras * horaMs) };
  } catch { return null; }
}

export function idRegistroColeta(ofertaId: string, fonteRef: string, inicioRodada: Date, intervaloMinutos: number) {
  const intervaloMs = intervaloMinutos * minuto;
  const janelaUtc = Math.floor(+inicioRodada / intervaloMs) * intervaloMs;
  return `coleta-v1:${createHash("sha256").update(JSON.stringify([ofertaId, fonteRef, janelaUtc])).digest("hex")}`;
}

type Plano = NonNullable<ReturnType<typeof planejarColeta>>;
const identifica = ({ oferta, loja, produto, variante }: ContextoOferta) => [oferta.id, oferta.variantId, loja.id, produto.id, variante.id, oferta.listingId];

export async function persistirColeta(contexto: ContextoOferta, plano: Plano, registro: string, observadoEm: Date, ponto: Ponto,
  intervaloMinutos: number, podeContinuar: () => boolean = () => true) {
  return db.transaction(async (tx) => {
    const [oferta] = await tx.select().from(offers).where(eq(offers.id, contexto.oferta.id)).for("update");
    if (!oferta || !podeContinuar()) return "ignorada";
    const [produto] = await tx.select().from(products).where(eq(products.id, contexto.produto.id)).for("share");
    const [variante] = await tx.select().from(productVariants).where(eq(productVariants.id, oferta.variantId)).for("share");
    const [loja] = await tx.select().from(stores).where(eq(stores.id, oferta.storeId)).for("share");
    if (!produto || !variante || !loja || variante.productId !== produto.id) return "ignorada";
    const atual = { oferta, produto, variante, loja };
    const vigente = planejarColeta(atual, intervaloMinutos);
    if (!vigente || JSON.stringify(identifica(atual)) !== JSON.stringify(identifica(contexto)) || JSON.stringify(vigente) !== JSON.stringify(plano)) return "ignorada";
    const { fonte } = vigente;
    const availability = ponto.availability ?? "unknown";
    const installments = ponto.installments ?? null;
    const [anterior] = await tx.select().from(priceObservations).where(and(eq(priceObservations.offerId, oferta.id),
      eq(priceObservations.sourceReference, fonte.fonteRef), eq(priceObservations.sourceRecordId, registro)));
    if (anterior) {
      if (anterior.amountCents !== ponto.centavos || anterior.availability !== availability || anterior.conditions !== fonte.condicao ||
        anterior.currency !== "BRL" || anterior.shippingCents !== null || anterior.installments?.max !== installments?.max ||
        anterior.installments?.installmentCents !== installments?.installmentCents) falha("CONFLITO");
      return "repetida";
    }
    if (!podeContinuar() || (oferta.lastCheckedAt && +observadoEm - +oferta.lastCheckedAt < vigente.cadenciaMs)) return "ignorada";
    if (ponto.centavos === undefined && availability !== "out_of_stock") return "ignorada";
    if (ponto.centavos !== undefined) {
      const [criado] = await tx.insert(priceObservations).values({ offerId: oferta.id, amountCents: ponto.centavos, currency: "BRL",
        observedAt: observadoEm, sourceReference: fonte.fonteRef, sourceRecordId: registro, conditions: fonte.condicao, availability, installments })
        .onConflictDoNothing({ target: chavePonto }).returning();
      if (!criado) falha("CONFLITO");
      const idade = Date.now() - +observadoEm;
      if (availability === "in_stock" && aVista(fonte.condicao) && idade >= 0 && idade <= fonte.prazoHoras * horaMs) {
        await dispararAlertas(tx, criado, oferta.variantId);
      }
    }
    await tx.update(offers).set({ availability, lastCheckedAt: observadoEm, installmentsMax: installments?.max ?? null,
      installmentCents: installments?.installmentCents ?? null }).where(eq(offers.id, oferta.id));
    if (!podeContinuar()) falha("INDISPONIVEL");
    return "gravada";
  });
}

export async function coletarOferta(contexto: ContextoOferta, intervaloMinutos: number, inicio: Date, podeContinuar: () => boolean = () => true) {
  const plano = planejarColeta(contexto, intervaloMinutos);
  if (!plano || !podeContinuar() || (contexto.oferta.lastCheckedAt && +inicio - +contexto.oferta.lastCheckedAt < plano.cadenciaMs)) return "ignorada";
  const { urlFinal, extracao: { fatos } } = await coletarExtracao(plano.url, plano.politica,
    { sku: plano.sku, vendedor: plano.vendedor ?? undefined, exigirUrlAnuncio: true });
  const o = fatos.oferta;
  if (urlFinal !== plano.url || fatos.sku !== plano.sku || !o || (o.vendedor ?? null) !== plano.vendedor) return "ignorada";
  const comparavel = o.preco?.moeda === "BRL" && o.condicao === plano.fonte.condicao;
  const ponto = { availability: o.disponibilidade, centavos: comparavel ? o.preco?.centavos : undefined, installments: comparavel ? o.parcelas : undefined };
  return persistirColeta(contexto, plano, idRegistroColeta(contexto.oferta.id, plano.fonte.fonteRef, inicio, intervaloMinutos), new Date(), ponto, intervaloMinutos, podeContinuar);
}

export async function rodarColeta(config: Config, continuar: () => boolean = () => true) {
  const client = await pool.connect();
  let conectado = true;
  let travou = false;
  const desconectou = () => { conectado = false; };
  client.on("error", desconectou);
  client.on("end", desconectou);
  try {
    const { rows: [row] } = await client.query<{ obtido: boolean }>("select pg_try_advisory_lock($1::bigint) as obtido", [lock]);
    travou = row.obtido;
    if (!travou) return { estado: "ocupada" as const };
    const inicio = new Date();
    const grupos = new Map<string, ContextoOferta[]>();
    const rows = await contextoOfertas(db).where(and(eq(offers.status, "active"), eq(products.status, "published"), eq(stores.isActive, true)))
      .orderBy(sql`coalesce(${offers.lastCheckedAt}, '-infinity'::timestamptz)`, offers.id);
    for (const row of rows) {
      const grupo = grupos.get(row.loja.id);
      if (grupo) grupo.push(row); else grupos.set(row.loja.id, [row]);
    }
    const fila = grupos.values();
    const totais = { gravada: 0, repetida: 0, ignorada: 0, falha: 0 };
    const podeContinuar = () => conectado && continuar();
    await Promise.all(Array.from({ length: Math.min(config.concorrencia, grupos.size) }, async () => {
      for (let grupo = fila.next(); !grupo.done && podeContinuar(); grupo = fila.next()) {
        for (const row of grupo.value) {
          if (!podeContinuar()) break;
          try { totais[await coletarOferta(row, config.intervaloMinutos, inicio, podeContinuar)]++; }
          catch { totais.falha++; }
        }
      }
    }));
    return { estado: conectado ? "concluida" : "interrompida", inicio: inicio.toISOString(), duracaoMs: Date.now() - +inicio, ...totais };
  } finally {
    // Encerra a sessão dedicada para liberar o advisory lock mesmo em erro.
    client.removeListener("end", desconectou);
    client.release(travou || !conectado);
    client.removeListener("error", desconectou);
  }
}
