import { and, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { categories, favorites, offerReports, productSuggestions, products } from "../../db/schema";
import { camposProduto, produtoPublico } from "../catalogo/projecao";
import { iso, leitura, offset, paginaValida, tamanhoPagina, validar } from "../contratos";
import { exigirMembro } from "../identidade";
import { estadoSugestao } from "../moderacao/revisao";
export { definirFavorito, sugerirProduto, avisarOfertaEncerrada } from "./actions";
export { criarAlertaPreco, editarAlertaPreco, cancelarAlertaPreco, listarAlertasPreco, marcarAlertaPrecoLido } from "./actions";
export type { AlertaPreco, ListaAlertasPreco, NovoAlertaPreco, EditarAlertaPreco, IdAlertaPreco } from "./alertas";

const paginacao = z.strictObject({ pagina: paginaValida });
export async function minhaArea() {
  return leitura(async () => {
    const usuario = await exigirMembro();
    const [[fav], [sug], [avisos]] = await Promise.all([
      db.select({ total: count() }).from(favorites).innerJoin(products, eq(products.id, favorites.productId)).where(and(eq(favorites.userId, usuario.id), eq(products.status, "published"))),
      db.select({ total: count() }).from(productSuggestions).where(eq(productSuggestions.authorId, usuario.id)),
      db.select({ total: count() }).from(offerReports).where(eq(offerReports.authorId, usuario.id)),
    ]);
    return { usuario, favoritos: fav.total, sugestoes: sug.total, avisos: avisos.total };
  });
}

export async function listarFavoritos(input: z.input<typeof paginacao> = {}) {
  return leitura(async () => {
    const usuario = await exigirMembro();
    const { pagina } = validar(paginacao, input);
    return db.transaction(async (tx) => {
      const where = and(eq(favorites.userId, usuario.id), eq(products.status, "published"));
      const [total] = await tx.select({ value: count() }).from(favorites).innerJoin(products, eq(favorites.productId, products.id)).where(where);
      const itens = await tx.select(camposProduto).from(favorites).innerJoin(products, eq(favorites.productId, products.id))
        .innerJoin(categories, eq(products.categoryId, categories.id)).where(where).orderBy(desc(favorites.createdAt), products.id).limit(tamanhoPagina).offset(offset(pagina));
      return { itens: itens.map(produtoPublico), pagina, total: total.value };
    }, { accessMode: "read only", isolationLevel: "repeatable read" });
  });
}

export async function listarSugestoes(input: z.input<typeof paginacao> = {}) {
  return leitura(async () => {
    const usuario = await exigirMembro();
    const { pagina } = validar(paginacao, input);
    return db.transaction(async (tx) => {
      const where = eq(productSuggestions.authorId, usuario.id);
      const [total] = await tx.select({ value: count() }).from(productSuggestions).where(where);
      const itens = await tx.select().from(productSuggestions).where(where).orderBy(desc(productSuggestions.createdAt), productSuggestions.id).limit(tamanhoPagina).offset(offset(pagina));
      return { itens: itens.map((s) => ({ id: s.id, descricao: s.description, url: s.suggestedUrl, estado: estadoSugestao[s.status],
        motivo: s.reviewNote, criadoEm: iso(s.createdAt), decididoEm: iso(s.reviewedAt) })), pagina, total: total.value };
    }, { accessMode: "read only", isolationLevel: "repeatable read" });
  });
}
