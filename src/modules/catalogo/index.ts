import { and, count, eq, exists, ilike, or, sql } from "drizzle-orm";
import { unstable_noStore as noStore } from "next/cache";
import { z } from "zod";
import { db, type Banco } from "../../db";
import { categories, offers, products, productVariants, stores } from "../../db/schema";
import { falha, leitura, offset, paginaValida, periodoValido, slugValido, tamanhoPagina, uuid, validar } from "../contratos";
import { guiaDestaque } from "../guias";
import { contextoOferta, ofertaPublica, ofertasDoProduto } from "../ofertas";
import { historicoDaOferta, ofertaVisivel } from "../precos";
import { camposProduto, categoriaPublica, produtoPublico, variantePublica } from "./projecao";
export type { ProdutoPublico } from "./projecao";

const produtosPublicados = eq(products.status, "published");
const ordenacao = sql`${products.publishedAt} desc nulls last`;
const consultaProduto = (banco: Banco) => banco.select(camposProduto).from(products).innerJoin(categories, eq(products.categoryId, categories.id));

export async function home() {
  noStore();
  return leitura(() => db.transaction(async (tx) => {
    const guia = await guiaDestaque(tx);
    const cats = await tx.select().from(categories).orderBy(categories.sortOrder, categories.id);
    const recentes = await consultaProduto(tx).where(produtosPublicados).orderBy(ordenacao, products.id).limit(8);
    return { guiaDestaque: guia, categorias: cats.map(categoriaPublica), produtosRecentes: recentes.map(produtoPublico) };
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}

export const filtrosProdutos = z.strictObject({ q: z.string().trim().max(120).optional(), categoria: slugValido.optional(), loja: slugValido.optional(), pagina: paginaValida });
export async function listarProdutos(input: z.input<typeof filtrosProdutos> = {}) {
  noStore();
  const { q, categoria, loja, pagina } = validar(filtrosProdutos, input);
  const pattern = q && `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  return leitura(() => db.transaction(async (tx) => {
    const where = and(produtosPublicados, categoria ? eq(categories.slug, categoria) : undefined,
      pattern ? or(ilike(products.title, pattern), exists(tx.select({ one: sql`1` }).from(productVariants).where(and(
        eq(productVariants.productId, products.id), or(ilike(productVariants.name, pattern), exists(sql`(select 1 from jsonb_each_text(${productVariants.attributes}) as atributo where lower(atributo.key) = 'modelo' and atributo.value ilike ${pattern})`)),
      )))) : undefined,
      loja ? exists(tx.select({ one: sql`1` }).from(productVariants).innerJoin(offers, eq(productVariants.id, offers.variantId))
        .innerJoin(stores, eq(offers.storeId, stores.id)).where(and(eq(productVariants.productId, products.id), eq(offers.status, "active"), eq(stores.identifier, loja), eq(stores.isActive, true)))) : undefined);
    const [total] = await tx.select({ total: count() }).from(products).innerJoin(categories, eq(products.categoryId, categories.id)).where(where);
    const itens = await consultaProduto(tx).where(where).orderBy(ordenacao, products.id).limit(tamanhoPagina).offset(offset(pagina));
    return { itens: itens.map(produtoPublico), pagina, total: total.total };
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}

const selecaoProduto = z.strictObject({ slug: slugValido, variante: uuid.optional(), oferta: uuid.optional(), periodo: periodoValido });
export async function obterProduto(slug: string, variante?: string, oferta?: string, periodo?: z.input<typeof periodoValido>) {
  noStore();
  const args = validar(selecaoProduto, { slug, variante, oferta, periodo });
  const agora = new Date();
  return leitura(() => db.transaction(async (tx) => {
    const [row] = await consultaProduto(tx).where(and(produtosPublicados, eq(products.slug, args.slug))).limit(1);
    if (!row) falha("NAO_ENCONTRADO");
    const variantes = await tx.select().from(productVariants).where(eq(productVariants.productId, row.produto.id)).orderBy(productVariants.name, productVariants.id);
    const candidatas = await ofertasDoProduto(tx, row.produto.id);
    const visiveis: typeof candidatas = [];
    for (const item of candidatas) if (await ofertaVisivel(tx, item, agora)) visiveis.push(item);
    const varianteLocal = variantes.find((item) => item.id === args.variante);
    const ofertaLocal = visiveis.find((item) => item.oferta.id === args.oferta);
    if (args.variante && !varianteLocal) {
      const [outra] = await tx.select({ id: productVariants.id }).from(productVariants).innerJoin(products, eq(products.id, productVariants.productId))
        .where(and(eq(productVariants.id, args.variante), produtosPublicados)).limit(1);
      if (!outra) falha("NAO_ENCONTRADO");
    }
    if (args.oferta && !ofertaLocal) {
      const outra = await contextoOferta(tx, args.oferta);
      if (!outra || !await ofertaVisivel(tx, outra, agora)) falha("NAO_ENCONTRADO");
    }
    if ((args.variante && !varianteLocal) || (args.oferta && !ofertaLocal) || (varianteLocal && ofertaLocal && ofertaLocal.oferta.variantId !== varianteLocal.id)) falha("REGRA_INVALIDA");
    const varianteId = varianteLocal?.id ?? ofertaLocal?.oferta.variantId ?? variantes[0]?.id ?? null;
    const selecionaveis = visiveis.filter((item) => item.oferta.variantId === varianteId);
    const escolhida = ofertaLocal ?? selecionaveis.find((item) => item.oferta.status === "active") ?? selecionaveis[0];
    return { produto: produtoPublico(row), variantes: variantes.map(variantePublica), ofertas: visiveis.map(ofertaPublica),
      selecao: { varianteId, ofertaId: escolhida?.oferta.id ?? null },
      historico: escolhida ? await historicoDaOferta(tx, escolhida, args.periodo, agora) : null };
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}
