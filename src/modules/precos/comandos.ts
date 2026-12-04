import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Transacao } from "../../db";
import { offers, priceObservations, products, stores } from "../../db/schema";
import { dataOffset, falha, inteiroPositivo, texto, uuid } from "../contratos";
import { contextoOferta } from "../ofertas";
import { fontesDePreco } from "./politica";

export const entradaRegistroPreco = z.strictObject({ ofertaId: uuid, varianteId: uuid, fonteRef: texto(200), origemId: texto(200),
  centavos: inteiroPositivo, moeda: z.literal("BRL"), observadoEm: dataOffset, condicao: texto(200),
  freteCentavos: z.number().int().min(0).max(2147483647).optional() });

export async function gravarPreco(tx: Transacao, a: z.output<typeof entradaRegistroPreco>) {
  const [oferta] = await tx.select().from(offers).where(eq(offers.id, a.ofertaId)).for("share");
  if (!oferta) falha("NAO_ENCONTRADO");
  const contexto = await contextoOferta(tx, a.ofertaId);
  if (!contexto) falha("NAO_ENCONTRADO");
  const [produto] = await tx.select().from(products).where(eq(products.id, contexto.produto.id)).for("share");
  const [loja] = await tx.select().from(stores).where(eq(stores.id, contexto.loja.id)).for("share");
  const fonte = fontesDePreco(loja?.pricePolicy)?.fontes.find((f) => f.fonteRef === a.fonteRef && f.permiteArmazenar && f.condicao === a.condicao);
  if (!oferta.publishedAt || !["active", "under_review"].includes(oferta.status) || produto?.status !== "published" ||
    oferta.variantId !== a.varianteId || !fonte || a.observadoEm.getTime() > Date.now()) falha("REGRA_INVALIDA");
  const key = [priceObservations.offerId, priceObservations.sourceReference, priceObservations.sourceRecordId];
  const [criado] = await tx.insert(priceObservations).values({ offerId: a.ofertaId, amountCents: a.centavos, currency: a.moeda,
    observedAt: a.observadoEm, sourceReference: a.fonteRef, sourceRecordId: a.origemId, conditions: a.condicao, shippingCents: a.freteCentavos }).onConflictDoNothing({ target: key }).returning({ id: priceObservations.id });
  if (criado) return { id: criado.id, criado: true };
  const [atual] = await tx.select().from(priceObservations).where(and(eq(priceObservations.offerId, a.ofertaId),
    eq(priceObservations.sourceReference, a.fonteRef), eq(priceObservations.sourceRecordId, a.origemId)));
  if (!atual || atual.amountCents !== a.centavos || atual.currency !== a.moeda || atual.observedAt.getTime() !== a.observadoEm.getTime() ||
    atual.conditions !== a.condicao || atual.shippingCents !== (a.freteCentavos ?? null) || atual.availability !== "unknown" || atual.installments !== null) falha("CONFLITO");
  return { id: atual.id, criado: false };
}
