import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Transacao } from "../../db";
import { guideProducts, guides, products } from "../../db/schema";
import { falha, inteiroPositivo, slugValido, texto, uuid } from "../contratos";
import { estadoEditorial, estadoEditorialBanco, identidadeEdicao } from "../moderacao/validacao";

export const editarGuia = z.strictObject({ ...identidadeEdicao, titulo: texto(160), slug: slugValido, resumo: texto(),
  conteudo: texto(50000), estado: estadoEditorial, destaque: z.boolean(),
  itens: z.array(z.strictObject({ produtoId: uuid, posicao: inteiroPositivo, nota: texto().optional() })).max(500) });

export async function gravarGuia(tx: Transacao, a: z.output<typeof editarGuia>) {
  if (a.destaque && a.estado !== "publicado") falha("REGRA_INVALIDA");
  const ids = a.itens.map((item) => item.produtoId);
  if (new Set(ids).size !== ids.length || new Set(a.itens.map((item) => item.posicao)).size !== ids.length) falha("CONFLITO");
  if (ids.length) {
    const vinculados = await tx.select({ id: products.id }).from(products).where(inArray(products.id, ids)).for("key share");
    if (vinculados.length !== ids.length) falha("REGRA_INVALIDA");
  }
  const [atual] = a.id ? await tx.select().from(guides).where(eq(guides.id, a.id)).for("update") : [];
  if (a.id && !atual) falha("NAO_ENCONTRADO");
  if (atual && (atual.version !== a.versao || ((atual.publishedAt || atual.status === "published") && atual.slug !== a.slug))) falha("CONFLITO");
  const agora = new Date();
  const campos = { title: a.titulo, slug: a.slug, summary: a.resumo, content: a.conteudo, status: estadoEditorialBanco[a.estado],
    featured: a.destaque, publishedAt: atual?.publishedAt ?? (a.estado === "publicado" || atual?.status === "published" ? agora : null), updatedAt: agora };
  const [guia] = atual ? await tx.update(guides).set({ ...campos, version: sql`${guides.version} + 1` })
    .where(and(eq(guides.id, atual.id), eq(guides.version, atual.version))).returning() : await tx.insert(guides).values(campos).returning();
  if (!guia) falha("CONFLITO");
  if (atual) await tx.delete(guideProducts).where(eq(guideProducts.guideId, guia.id));
  if (ids.length) await tx.insert(guideProducts).values(a.itens.map((item) => ({ guideId: guia.id, productId: item.produtoId, position: item.posicao, note: item.nota })));
  return { id: guia.id, versao: guia.version, estado: a.estado };
}
