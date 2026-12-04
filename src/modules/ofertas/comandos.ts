import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Transacao } from "../../db";
import { offers, products, productVariants, stores } from "../../db/schema";
import { dataOffset, falha, inteiroPositivo, texto, urlHttps, uuid } from "../contratos";
import { contextoOferta } from ".";
import { checagemPublicacao, estadoBanco, estadoOferta, estadosOferta, destinoPermitido, validarPublicacao, validarTransicao } from "./regras";

const textoCupom = (max: number) => texto(max).refine((valor) => !valor.includes("\0"), "Use texto sem caracteres nulos.");
export const editarOferta = z.strictObject({ id: uuid.optional(), versao: inteiroPositivo.optional(), varianteId: uuid, lojaId: uuid,
  anuncioRef: texto(200), vendedorRef: texto(200).optional(), urlAfiliada: urlHttps, rotuloAfiliado: texto(),
  couponCode: textoCupom(80).nullish(), couponNote: textoCupom(500).nullish(), couponExpiresAt: dataOffset.nullish(),
}).refine((a) => !a.couponExpiresAt || a.couponCode !== null && (a.id !== undefined || a.couponCode !== undefined),
  { path: ["couponExpiresAt"], message: "A validade exige um código de cupom." });

export type EntradaEditarOferta = z.input<typeof editarOferta>;
export const transicaoOferta = z.strictObject({ id: uuid, versao: inteiroPositivo, destino: estadoOferta, motivo: texto(), checagem: checagemPublicacao.optional() });

function resultadoOferta(oferta: typeof offers.$inferSelect) {
  return { id: oferta.id, versao: oferta.version, estado: estadosOferta[oferta.status] };
}

export async function gravarOferta(tx: Transacao, a: z.output<typeof editarOferta>) {
  const [atual] = a.id ? await tx.select().from(offers).where(eq(offers.id, a.id)).for("update") : [];
  if (a.id && !atual) falha("NAO_ENCONTRADO");
  if (atual && (atual.version !== a.versao || atual.status === "ended" || atual.variantId !== a.varianteId || atual.storeId !== a.lojaId ||
    atual.listingId !== a.anuncioRef || atual.seller !== (a.vendedorRef ?? null) || (atual.status === "active" && atual.affiliateUrl !== a.urlAfiliada))) falha("CONFLITO");
  const [variante] = await tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.id, a.varianteId)).for("share");
  const [loja] = await tx.select().from(stores).where(eq(stores.id, a.lojaId)).for("share");
  if (!variante || !loja || !destinoPermitido(a.urlAfiliada, loja.urlRules?.allowedHosts)) falha("REGRA_INVALIDA");
  const couponCode = a.couponCode === undefined ? atual?.couponCode : a.couponCode;
  const couponExpiresAt = a.couponExpiresAt === undefined ? atual?.couponExpiresAt : a.couponExpiresAt;
  if (couponExpiresAt && !couponCode) falha("REGRA_INVALIDA");
  const data = { affiliateUrl: a.urlAfiliada, affiliateLabel: a.rotuloAfiliado,
    couponCode: a.couponCode, couponNote: a.couponNote, couponExpiresAt: a.couponExpiresAt };
  if (!atual) {
    const [oferta] = await tx.insert(offers).values({ ...data, variantId: a.varianteId, storeId: a.lojaId, listingId: a.anuncioRef, seller: a.vendedorRef }).returning();
    return resultadoOferta(oferta);
  }
  const [oferta] = await tx.update(offers).set({ ...data, updatedAt: new Date(), version: sql`${offers.version} + 1` })
    .where(and(eq(offers.id, atual.id), eq(offers.version, atual.version))).returning();
  if (!oferta) falha("CONFLITO");
  return resultadoOferta(oferta);
}

export async function aplicarTransicao(tx: Transacao, a: z.output<typeof transicaoOferta>) {
  const [atual] = await tx.select().from(offers).where(eq(offers.id, a.id)).for("update");
  if (!atual) falha("NAO_ENCONTRADO");
  if (atual.version !== a.versao) falha("CONFLITO");
  validarTransicao(estadosOferta[atual.status], a.destino);
  if (a.destino === "ativa") {
    const contexto = await contextoOferta(tx, a.id);
    if (!contexto) falha("REGRA_INVALIDA");
    const [p] = await tx.select().from(products).where(eq(products.id, contexto.produto.id)).for("share");
    const [l] = await tx.select().from(stores).where(eq(stores.id, atual.storeId)).for("share");
    if (!l || !atual.listingId?.trim()) falha("REGRA_INVALIDA");
    validarPublicacao({ produtoPublicado: p?.status === "published", lojaAtiva: l.isActive, hosts: l.urlRules?.allowedHosts,
      url: atual.affiliateUrl, rotulo: atual.affiliateLabel, checagem: a.checagem });
  }
  const agora = new Date();
  const [oferta] = await tx.update(offers).set({ status: estadoBanco[a.destino], publishedAt: atual.publishedAt ?? agora,
    endedAt: a.destino === "encerrada" ? agora : null, updatedAt: agora, version: sql`${offers.version} + 1` })
    .where(and(eq(offers.id, atual.id), eq(offers.version, a.versao))).returning();
  if (!oferta) falha("CONFLITO");
  return resultadoOferta(oferta);
}
