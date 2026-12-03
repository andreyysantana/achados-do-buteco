import { categories, products, productVariants } from "../../db/schema";
import { iso } from "../contratos";

export const camposProduto = { produto: products, categoria: categories };
export function categoriaPublica(c: Pick<typeof categories.$inferSelect, "id" | "name" | "slug">) {
  return { id: c.id, nome: c.name, slug: c.slug };
}
export function produtoPublico({ produto: p, categoria }: { produto: typeof products.$inferSelect; categoria: typeof categories.$inferSelect }) {
  return { id: p.id, titulo: p.title, slug: p.slug, recomendacao: p.recommendation, imagemUrl: p.imageLicense?.trim() ? p.imageUrl : null,
    licencaImagem: p.imageLicense, categoria: categoriaPublica(categoria), publicadoEm: iso(p.publishedAt), url: `/produtos/${p.slug}` };
}
export const variantePublica = (v: typeof productVariants.$inferSelect) => ({ id: v.id, nome: v.name, atributos: v.attributes });
export type ProdutoPublico = ReturnType<typeof produtoPublico>;
