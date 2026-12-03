import { and, count, eq, sql } from "drizzle-orm";
import { unstable_noStore as noStore } from "next/cache";
import { z } from "zod";
import { db, type Banco } from "../../db";
import { categories, guideProducts, guides, products } from "../../db/schema";
import { camposProduto, produtoPublico } from "../catalogo/projecao";
import { falha, iso, leitura, offset, paginaValida, slugValido, tamanhoPagina, validar } from "../contratos";

export function resumoGuia(g: typeof guides.$inferSelect) {
  return { id: g.id, titulo: g.title, slug: g.slug, resumo: g.summary, destaque: g.featured,
    publicadoEm: iso(g.publishedAt), url: `/guias/${g.slug}` };
}
export type ResumoGuia = ReturnType<typeof resumoGuia>;

export async function guiaDestaque(banco: Banco) {
  const [guia] = await banco.select().from(guides).where(and(eq(guides.status, "published"), eq(guides.featured, true))).limit(1);
  return guia ? resumoGuia(guia) : null;
}

const filtros = z.strictObject({ pagina: paginaValida });
export async function listarGuias(input: z.input<typeof filtros> = {}) {
  noStore();
  const { pagina } = validar(filtros, input);
  return leitura(() => db.transaction(async (tx) => {
    const where = eq(guides.status, "published");
    const [total] = await tx.select({ total: count() }).from(guides).where(where);
    const itens = await tx.select().from(guides).where(where).orderBy(sql`${guides.publishedAt} desc nulls last`, guides.id)
      .limit(tamanhoPagina).offset(offset(pagina));
    return { itens: itens.map(resumoGuia), pagina, total: total.total };
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}

export async function obterGuia(slug: string) {
  noStore();
  const slugValidado = validar(slugValido, slug);
  return leitura(() => db.transaction(async (tx) => {
    const [guia] = await tx.select().from(guides).where(and(eq(guides.slug, slugValidado), eq(guides.status, "published"))).limit(1);
    if (!guia) falha("NAO_ENCONTRADO");
    const itens = await tx.select({ ...camposProduto, posicao: guideProducts.position, nota: guideProducts.note }).from(guideProducts)
      .innerJoin(products, eq(guideProducts.productId, products.id)).innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(eq(guideProducts.guideId, guia.id), eq(products.status, "published"))).orderBy(guideProducts.position, products.id);
    return { ...resumoGuia(guia), conteudo: guia.content, produtos: itens.map((item) => ({ produto: produtoPublico(item), posicao: item.posicao, nota: item.nota })) };
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}
