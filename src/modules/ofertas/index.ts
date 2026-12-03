import { and, eq, inArray } from "drizzle-orm";
import { db, type Banco } from "../../db";
import { offers, products, productVariants, stores } from "../../db/schema";
import { destinoPermitido, estadosOferta } from "./regras";

export const contextoOfertas = (banco: Banco) => banco.select({ oferta: offers, variante: productVariants, loja: stores, produto: products })
  .from(offers).innerJoin(productVariants, eq(offers.variantId, productVariants.id))
  .innerJoin(products, eq(productVariants.productId, products.id)).innerJoin(stores, eq(offers.storeId, stores.id));
export type ContextoOferta = Awaited<ReturnType<typeof contextoOfertas>>[number];
export const contextoOferta = async (banco: Banco, id: string) => (await contextoOfertas(banco).where(eq(offers.id, id)).limit(1))[0];
export const ofertasDoProduto = (banco: Banco, id: string) => contextoOfertas(banco)
  .where(and(eq(products.id, id), eq(products.status, "published"), inArray(offers.status, ["active", "under_review", "ended"]))).orderBy(offers.id);

export function podeComprar({ oferta, loja, produto }: ContextoOferta) {
  return produto.status === "published" && oferta.status === "active" && loja.isActive && !!oferta.affiliateLabel.trim() && destinoPermitido(oferta.affiliateUrl, loja.urlRules?.allowedHosts);
}

export function ofertaPublica(contexto: ContextoOferta) {
  const { oferta, loja } = contexto;
  return { id: oferta.id, varianteId: oferta.variantId, loja: { id: loja.id, nome: loja.name, slug: loja.identifier },
    estado: estadosOferta[oferta.status], rotuloAfiliado: oferta.affiliateLabel,
    urlSaida: podeComprar(contexto) ? `/api/ofertas/${oferta.id}/saida` : null };
}

export async function obterContextoOferta(id: string) { return contextoOferta(db, id); }
export * from "./regras";
