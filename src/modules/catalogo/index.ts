import { and, count, eq, exists, inArray, sql } from "drizzle-orm";
import { unstable_noStore as noStore } from "next/cache";
import { z } from "zod";
import { db, type Banco } from "../../db";
import { categories, offers, products, productVariants, stores } from "../../db/schema";
import { falha, leitura, offset, paginaValida, periodoValido, slugValido, tamanhoPagina, uuid, validar } from "../contratos";
import { guiaDestaque } from "../guias";
import { contextoOferta, contextoOfertas, ofertasDoProduto } from "../ofertas";
import { historicoDaOferta, ofertaVisivel } from "../precos";
import { aVista, semVeredito } from "../precos/veredito";
import { ordenarCompra, projetarOfertas, type OfertaVitrine } from "../precos/vitrine";
import { relevanciaProduto } from "./busca";
import { camposProduto, categoriaPublica, produtoPublico, variantePublica } from "./projecao";
import { estadoOfertaPublico } from "./publico";
export type { EstadoOfertaPublico } from "./publico";
export type { ProdutoPublico } from "./projecao";

const produtosPublicados = eq(products.status, "published");
const ordenacao = sql`${products.publishedAt} desc nulls last`;
const consultaProduto = (banco: Banco) => banco.select(camposProduto).from(products).innerJoin(categories, eq(products.categoryId, categories.id));

export type SeloOferta = "em_promocao" | "menor_preco" | "encerrada";
function ofertaCard(o: OfertaVitrine) {
  const comparavel = o.condicao !== null && aVista(o.condicao);
  return { id: o.id, varianteId: o.varianteId, varianteNome: o.varianteNome, loja: o.loja, couponCode: o.couponCode, availability: o.availability,
    precoAtualCentavos: comparavel ? o.precoAtualCentavos : null, observadoEm: comparavel ? o.observadoEm : null,
    condicao: comparavel ? o.condicao : null, veredito: comparavel ? o.vereditos[30] : semVeredito };
}

async function montarCards(banco: Banco, rows: Awaited<ReturnType<typeof consultaProduto>>, loja?: string) {
  if (!rows.length) return [];
  const contextos = await contextoOfertas(banco).where(and(inArray(products.id, rows.map((r) => r.produto.id)),
    inArray(offers.status, ["active", "under_review", "ended"]), loja ? eq(stores.identifier, loja) : undefined));
  const projetadas = await projetarOfertas(banco, contextos, new Date(), 30, false);
  const porProduto = Map.groupBy(projetadas, (o) => o.produtoId);
  return rows.map((row) => {
    const produto = produtoPublico(row);
    const ofertas = porProduto.get(produto.id) ?? [];
    const melhor = ordenarCompra(ofertas)[0];
    const melhorOferta = melhor ? ofertaCard(melhor) : null;
    // O payload público não expõe estados editoriais internos: só há oferta
    // "ativa" ou "sem_ofertas". O selo "encerrada" continua sendo um selo
    // público legítimo (badge de oferta encerrada), calculado à parte.
    const estadoOferta = estadoOfertaPublico(ofertas.map((o) => o.estado));
    const semOfertaAtiva = estadoOferta === "sem_ofertas" && ofertas.some((o) => o.estado === "encerrada");
    // O modelo não contém promoção verificada; cupom ou oferta ativa não comprovam desconto.
    const selo: SeloOferta | null = melhorOferta?.veredito.estado === "novo_minimo" || melhorOferta?.veredito.estado === "no_minimo" ? "menor_preco" :
      semOfertaAtiva ? "encerrada" : null;
    return { ...produto, melhorOferta, estadoOferta, selo, url: melhor ? `${produto.url}?variante=${melhor.varianteId}` : produto.url };
  });
}

export type ProdutoCard = Awaited<ReturnType<typeof montarCards>>[number];

export async function listarCardsPorCategorias(slugs: readonly string[], banco: Banco = db): Promise<ProdutoCard[]> {
  noStore();
  return leitura(async () => {
    const alvos = [...new Set(slugs)];
    if (!alvos.length) return [];
    const rows = await consultaProduto(banco).where(and(produtosPublicados, inArray(categories.slug, alvos)))
      .orderBy(ordenacao, products.id);
    return montarCards(banco, rows);
  });
}

export async function home() {
  noStore();
  return leitura(() => db.transaction(async (tx) => {
    const guia = await guiaDestaque(tx);
    // Categorias sem produto publicado ficam ocultas na vitrine pública
    // (ex.: slots de montagem ainda vazios), mas continuam visíveis no admin.
    const cats = await tx.select().from(categories).where(exists(
      tx.select({ one: sql`1` }).from(products).where(and(eq(products.categoryId, categories.id), produtosPublicados)),
    )).orderBy(categories.sortOrder, categories.id);
    const recentes = await consultaProduto(tx).where(produtosPublicados).orderBy(ordenacao, products.id).limit(8);
    return { guiaDestaque: guia, categorias: cats.map(categoriaPublica), produtosRecentes: await montarCards(tx, recentes) };
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}

export const filtrosProdutos = z.strictObject({ q: z.string().trim().max(120).refine((v) => !v.includes("\0")).optional(),
  categoria: slugValido.optional(), loja: slugValido.optional(), pagina: paginaValida });
export async function listarProdutos(input: z.input<typeof filtrosProdutos> = {}) {
  noStore();
  const { q, categoria, loja, pagina } = validar(filtrosProdutos, input);
  return leitura(() => db.transaction(async (tx) => {
    const where = and(produtosPublicados, categoria ? eq(categories.slug, categoria) : undefined,
      q ? sql`${relevanciaProduto(q)} < 3` : undefined,
      loja ? exists(tx.select({ one: sql`1` }).from(productVariants).innerJoin(offers, eq(productVariants.id, offers.variantId))
        .innerJoin(stores, eq(offers.storeId, stores.id)).where(and(eq(productVariants.productId, products.id), eq(offers.status, "active"), eq(stores.identifier, loja), eq(stores.isActive, true)))) : undefined);
    const [total] = await tx.select({ total: count() }).from(products).innerJoin(categories, eq(products.categoryId, categories.id)).where(where);
    const itens = await consultaProduto(tx).where(where).orderBy(ordenacao, products.id).limit(tamanhoPagina).offset(offset(pagina));
    return { itens: await montarCards(tx, itens, loja), pagina, total: total.total };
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
    const visiveis = await projetarOfertas(tx, candidatas, agora, args.periodo);
    const varianteLocal = variantes.find((item) => item.id === args.variante);
    const ofertaLocal = visiveis.find((item) => item.id === args.oferta);
    if (args.variante && !varianteLocal) {
      const [outra] = await tx.select({ id: productVariants.id }).from(productVariants).innerJoin(products, eq(products.id, productVariants.productId))
        .where(and(eq(productVariants.id, args.variante), produtosPublicados)).limit(1);
      if (!outra) falha("NAO_ENCONTRADO");
    }
    if (args.oferta && !ofertaLocal) {
      const outra = await contextoOferta(tx, args.oferta);
      if (!outra || !await ofertaVisivel(tx, outra, agora)) falha("NAO_ENCONTRADO");
    }
    if ((args.variante && !varianteLocal) || (args.oferta && !ofertaLocal) || (varianteLocal && ofertaLocal && ofertaLocal.varianteId !== varianteLocal.id)) falha("REGRA_INVALIDA");
    const varianteId = varianteLocal?.id ?? ofertaLocal?.varianteId ?? ordenarCompra(visiveis)[0]?.varianteId ?? variantes[0]?.id ?? null;
    const selecionaveis = visiveis.filter((item) => item.varianteId === varianteId);
    const melhor = ordenarCompra(selecionaveis)[0];
    const escolhida = ofertaLocal ?? melhor ?? selecionaveis.find((o) => o.estado === "ativa") ?? selecionaveis[0];
    const contexto = escolhida && candidatas.find((c) => c.oferta.id === escolhida.id);
    const { specs, pros, contras, checks, tags, editorialSummary } = row.produto;
    return { produto: { ...produtoPublico(row), specs, pros, contras, checks, tags, editorialSummary }, variantes: variantes.map(variantePublica), ofertas: visiveis,
      selecao: { varianteId, ofertaId: escolhida?.id ?? null, melhorOfertaId: melhor?.id ?? null },
      historico: contexto ? await historicoDaOferta(tx, contexto, args.periodo, agora) : null };
  }, { accessMode: "read only", isolationLevel: "repeatable read" }));
}

export type DetalheProduto = Awaited<ReturnType<typeof obterProduto>>;
