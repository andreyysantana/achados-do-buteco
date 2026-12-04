import { and, eq, gte, lte } from "drizzle-orm";
import { unstable_noStore as noStore } from "next/cache";
import { z } from "zod";
import { db, type Banco } from "../../db";
import { priceObservations, products, productVariants } from "../../db/schema";
import { falha, leitura, periodoValido, uuid, validar } from "../contratos";
import { contextoOferta, type ContextoOferta } from "../ofertas";
import { fonteComparavel } from "./politica";
import { inicioJanela, montarHistorico } from "./serie";
import { montarVeredito, semVeredito } from "./veredito";

export const entradaHistorico = z.strictObject({ produtoId: uuid, varianteId: uuid, ofertaId: uuid, periodo: periodoValido });
export type EntradaHistorico = z.input<typeof entradaHistorico>;
const filtroComparavel = (id: string, fonte: NonNullable<ReturnType<typeof fonteComparavel>>, agora: Date) => [
  eq(priceObservations.offerId, id), eq(priceObservations.currency, "BRL"), eq(priceObservations.conditions, fonte.condicao),
  eq(priceObservations.sourceReference, fonte.fonteRef), lte(priceObservations.observedAt, agora),
];

export async function ofertaVisivel(banco: Banco, { oferta, loja, produto }: ContextoOferta, agora: Date) {
  if (produto.status !== "published" || oferta.status === "draft") return false;
  if (oferta.status !== "ended") return true;
  const fonte = fonteComparavel(loja.pricePolicy);
  if (!fonte) return false;
  const [point] = await banco.select({ id: priceObservations.id }).from(priceObservations)
    .where(and(...filtroComparavel(oferta.id, fonte, agora))).limit(1);
  return !!point;
}

export async function historicoDaOferta(banco: Banco, { oferta, loja }: ContextoOferta, periodo: 30 | 90, agora: Date) {
  const fonte = fonteComparavel(loja.pricePolicy);
  const pontos = fonte ? await banco.select().from(priceObservations)
    .where(and(...filtroComparavel(oferta.id, fonte, agora), gte(priceObservations.observedAt, inicioJanela(agora, periodo)))) : [];
  return montarHistorico({ ofertaId: oferta.id, varianteId: oferta.variantId, periodo }, fonte, pontos, agora);
}

export async function consultarHistorico(input: EntradaHistorico) {
  noStore();
  const args = validar(entradaHistorico, input);
  const agora = new Date();
  return leitura(() => db.transaction(async (tx) => {
    const [produto] = await tx.select({ id: products.id }).from(products).where(and(eq(products.id, args.produtoId), eq(products.status, "published"))).limit(1);
    const [variante] = await tx.select({ id: productVariants.id, produtoId: productVariants.productId }).from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id)).where(and(eq(productVariants.id, args.varianteId), eq(products.status, "published"))).limit(1);
    const contexto = await contextoOferta(tx, args.ofertaId);
    if (!produto || !variante || !contexto || !await ofertaVisivel(tx, contexto, agora)) falha("NAO_ENCONTRADO");
    if (variante.produtoId !== produto.id || contexto.oferta.variantId !== variante.id) falha("REGRA_INVALIDA");
    return historicoDaOferta(tx, contexto, args.periodo, agora);
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}

export type Historico = Awaited<ReturnType<typeof consultarHistorico>>;

const entradaVeredito = z.strictObject({ ofertaId: uuid, periodo: periodoValido });

export async function consultarVeredito(input: z.input<typeof entradaVeredito>) {
  noStore();
  const { ofertaId, periodo } = validar(entradaVeredito, input);
  return leitura(() => db.transaction(async (tx) => {
    const contexto = await contextoOferta(tx, ofertaId);
    if (!contexto || contexto.produto.status !== "published" || contexto.oferta.status !== "active" || !contexto.loja.isActive) return semVeredito;
    const { oferta, loja } = contexto;
    const fonte = fonteComparavel(loja.pricePolicy);
    if (!fonte || !oferta.lastCheckedAt || oferta.availability !== "in_stock") return semVeredito;
    const agora = new Date();
    const pontos = await tx.select().from(priceObservations).where(and(...filtroComparavel(ofertaId, fonte, oferta.lastCheckedAt),
      eq(priceObservations.availability, "in_stock"), gte(priceObservations.observedAt, inicioJanela(agora, periodo))));
    return montarVeredito(oferta.lastCheckedAt, fonte, pontos, agora, periodo);
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}

export { consultarVeredito as veredito };
