import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Transacao } from "../../db";
import { offerReports, productSuggestions } from "../../db/schema";
import { falha, texto, uuid } from "../contratos";

export const tipoRevisao = z.enum(["sugestao", "aviso"]);
export const avisoPendente = sql`${offerReports.status} in ('open', 'reviewing')`;
export const decidir = z.strictObject({ tipo: tipoRevisao, ids: z.array(uuid).min(1).max(500),
  decisao: z.enum(["aprovada", "rejeitada"]), motivo: texto() });
export const estadoSugestao = { pending: "pendente", approved: "aprovada", rejected: "rejeitada" } as const;

export async function gravarDecisao(tx: Transacao, a: z.output<typeof decidir>, revisor: string) {
  if (new Set(a.ids).size !== a.ids.length || (a.tipo === "sugestao" && a.ids.length !== 1)) falha("REGRA_INVALIDA");
  const agora = new Date();
  if (a.tipo === "sugestao") {
    const [item] = await tx.select().from(productSuggestions).where(eq(productSuggestions.id, a.ids[0])).for("update");
    if (!item) falha("NAO_ENCONTRADO");
    if (item.status !== "pending") falha("CONFLITO");
    await tx.update(productSuggestions).set({ status: a.decisao === "aprovada" ? "approved" : "rejected", reviewerId: revisor,
      reviewNote: a.motivo, reviewedAt: agora, updatedAt: agora }).where(and(eq(productSuggestions.id, item.id), eq(productSuggestions.status, "pending")));
  } else {
    const itens = await tx.select().from(offerReports).where(inArray(offerReports.id, a.ids)).orderBy(offerReports.id).for("update");
    if (itens.length !== a.ids.length) falha("NAO_ENCONTRADO");
    if (new Set(itens.map((i) => i.offerId)).size !== 1) falha("REGRA_INVALIDA");
    if (itens.some((i) => i.status !== "open" && i.status !== "reviewing")) falha("CONFLITO");
    await tx.update(offerReports).set({ status: a.decisao === "aprovada" ? "resolved" : "dismissed", reviewerId: revisor,
      decision: a.motivo, reviewedAt: agora, updatedAt: agora }).where(and(inArray(offerReports.id, a.ids), avisoPendente));
  }
  return { ids: a.ids, estado: a.decisao };
}
