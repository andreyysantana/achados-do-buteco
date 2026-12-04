import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Transacao } from "../../db";
import { categories, offers, products, productVariants } from "../../db/schema";
import { falha, slugValido, texto, urlHttps, uuid } from "../contratos";
import { estadoEditorial, estadoEditorialBanco, identidadeEdicao } from "../moderacao/validacao";

export const editarProduto = z.strictObject({ ...identidadeEdicao, categoriaId: uuid, titulo: texto(160), slug: slugValido,
  recomendacao: texto(), imagemUrl: urlHttps.optional(), licencaImagem: texto().optional(), estado: estadoEditorial,
  variantes: z.array(z.strictObject({ id: uuid.optional(), nome: texto(160), atributos: z.record(z.string().min(1).max(120), texto(200)) })).max(500) });

const iguais = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([chave, valor]) => Object.hasOwn(b, chave) && b[chave] === valor);

export const recomendacaoPendente = "Recomendação editorial pendente de revisão.";
type CamposImportados = Pick<typeof products.$inferInsert, "editorialSummary" | "specs" | "pros" | "contras" | "checks" | "tags">;

export async function gravarProduto(tx: Transacao, a: z.output<typeof editarProduto>, importacao?: CamposImportados & { id: string }) {
  if (importacao && (a.id || a.estado !== "rascunho")) falha("REGRA_INVALIDA");
  if (a.estado === "publicado" && a.recomendacao === recomendacaoPendente) falha("REGRA_INVALIDA");
  if ((a.imagemUrl && !a.licencaImagem) || (a.estado === "publicado" && a.variantes.length === 0)) falha("REGRA_INVALIDA");
  const ids = a.variantes.flatMap((v) => v.id ? [v.id] : []);
  if (new Set(ids).size !== ids.length || new Set(a.variantes.map((v) => v.nome)).size !== a.variantes.length) falha("CONFLITO");
  const [cat] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, a.categoriaId)).for("key share");
  if (!cat) falha("REGRA_INVALIDA");
  const [atual] = a.id ? await tx.select().from(products).where(eq(products.id, a.id)).for("update") : [];
  if (a.id && !atual) falha("NAO_ENCONTRADO");
  if (atual && (atual.version !== a.versao || ((atual.publishedAt || atual.status === "published") && atual.slug !== a.slug))) falha("CONFLITO");
  const agora = new Date();
  const campos = { categoryId: a.categoriaId, title: a.titulo, slug: a.slug, recommendation: a.recomendacao,
    imageUrl: a.imagemUrl ?? null, imageLicense: a.imagemUrl ? a.licencaImagem : null, status: estadoEditorialBanco[a.estado],
    publishedAt: atual?.publishedAt ?? (a.estado === "publicado" || atual?.status === "published" ? agora : null), updatedAt: agora };
  const [produto] = atual ? await tx.update(products).set({ ...campos, version: sql`${products.version} + 1` })
    .where(and(eq(products.id, atual.id), eq(products.version, atual.version))).returning() :
    await tx.insert(products).values({ ...importacao, ...campos }).returning();
  if (!produto) falha("CONFLITO");
  const antigas = await tx.select().from(productVariants).where(eq(productVariants.productId, produto.id)).orderBy(productVariants.id).for("update");
  const porId = new Map(antigas.map((v) => [v.id, v]));
  if (ids.some((id) => !porId.has(id))) falha("REGRA_INVALIDA");
  const porEntrada = new Map(a.variantes.flatMap((v) => v.id ? [[v.id, v] as const] : []));
  const impactadas = antigas.filter((v) => !porEntrada.has(v.id) || !iguais(v.attributes, porEntrada.get(v.id)!.atributos));
  if (impactadas.length) {
    const [usada] = await tx.select({ id: offers.id }).from(offers).where(inArray(offers.variantId, impactadas.map((v) => v.id))).limit(1);
    if (usada) falha("CONFLITO");
  }
  const remover = antigas.filter((v) => !porEntrada.has(v.id)).map((v) => v.id);
  if (remover.length) await tx.delete(productVariants).where(inArray(productVariants.id, remover));
  // Nomes temporários permitem trocar nomes de duas variantes sem quebrar a unicidade.
  for (const v of antigas) if (porEntrada.has(v.id) && porEntrada.get(v.id)!.nome !== v.name) {
    await tx.update(productVariants).set({ name: `__temporario_${crypto.randomUUID()}` }).where(eq(productVariants.id, v.id));
  }
  for (const v of a.variantes) {
    if (v.id) await tx.update(productVariants).set({ name: v.nome, attributes: v.atributos, updatedAt: agora }).where(eq(productVariants.id, v.id));
    else await tx.insert(productVariants).values({ productId: produto.id, name: v.nome, attributes: v.atributos });
  }
  return { id: produto.id, versao: produto.version, estado: a.estado };
}
