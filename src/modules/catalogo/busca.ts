import { and, eq, exists, sql } from "drizzle-orm";
import type { Banco } from "../../db";
import { categories, products, productVariants } from "../../db/schema";
import { normalizarBusca, relevancia } from "../busca/sql";

export function relevanciaProduto(q: string) {
  return sql<number>`least(${relevancia(products.title, q)}, coalesce((
    select min(least(${relevancia(productVariants.name, q)}, coalesce((
      select min(${relevancia(sql`atributo.value`, q)}) from jsonb_each_text(${productVariants.attributes}) as atributo
      where lower(atributo.key) = 'modelo'), 3)))
    from ${productVariants} where ${productVariants.productId} = ${products.id}), 3))`;
}

export async function buscarProdutos(banco: Banco, q: string) {
  const rank = relevanciaProduto(q);
  const rows = await banco.select({ id: products.id, titulo: products.title, slug: products.slug }).from(products)
    .where(and(eq(products.status, "published"), sql`${rank} < 3`)).orderBy(rank, normalizarBusca(products.title), products.id).limit(5);
  return rows.map((r) => ({ ...r, url: `/produtos/${r.slug}` }));
}

export async function buscarCategorias(banco: Banco, q: string) {
  const rank = relevancia(categories.name, q);
  const rows = await banco.select({ id: categories.id, titulo: categories.name, slug: categories.slug }).from(categories)
    .where(and(sql`${rank} < 3`, exists(
      banco.select({ one: sql`1` }).from(products).where(and(eq(products.categoryId, categories.id), eq(products.status, "published"))),
    ))).orderBy(rank, normalizarBusca(categories.name), categories.id).limit(5);
  return rows.map((r) => ({ ...r, url: `/produtos?categoria=${encodeURIComponent(r.slug)}` }));
}
