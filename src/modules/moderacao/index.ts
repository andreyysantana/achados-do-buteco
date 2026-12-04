import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Transacao } from "../../db";
import { categories, guides, guideProducts, moderationEvents, offers, offerReports, priceObservations, products, productSuggestions, productVariants, stores } from "../../db/schema";
import { camposProduto, categoriaPublica, produtoPublico, variantePublica } from "../catalogo/projecao";
import { falha, iso, leitura, offset, paginaValida, tamanhoPagina, uuid, validar } from "../contratos";
import { resumoGuia } from "../guias";
import { exigirModerador } from "../identidade";
import { contextoOferta, contextoOfertas, destinosOferta, estadoBanco, estadoOferta, estadosOferta, type ContextoOferta } from "../ofertas";
import { fontesDePreco } from "../precos/politica";
import { avisoPendente, tipoRevisao } from "./revisao";
import { editorialPublico } from "./validacao";
export { salvarProduto, salvarOferta, transicionarOferta, registrarPreco, salvarGuia, decidirRevisao } from "./actions";

function painel<T>(fn: (tx: Transacao) => Promise<T>) {
  return leitura(async () => {
    await exigirModerador();
    return db.transaction(fn, { accessMode: "read only", isolationLevel: "repeatable read" });
  });
}

const paginacao = z.strictObject({ pagina: paginaValida });
const filtrosOfertas = paginacao.extend({ estado: estadoOferta.optional() });
const filtrosGuias = paginacao.extend({ id: uuid.optional() });
const filtrosRevisao = paginacao.extend({ tipo: tipoRevisao.optional() });
const listarCategorias = async (tx: Transacao) => (await tx.select().from(categories).orderBy(categories.sortOrder, categories.id)).map(categoriaPublica);

export async function adminDashboard() {
  return painel(async (tx) => {
    const [sugestoes] = await tx.select({ total: count() }).from(productSuggestions).where(eq(productSuggestions.status, "pending"));
    const [avisos] = await tx.select({ total: count() }).from(offerReports).where(avisoPendente);
    const [ofertas] = await tx.select({ total: count() }).from(offers).where(eq(offers.status, "under_review"));
    return { sugestoesPendentes: sugestoes.total, avisosPendentes: avisos.total, ofertasEmRevisao: ofertas.total };
  });
}

const produtoAdmin = (row: { produto: typeof products.$inferSelect; categoria: typeof categories.$inferSelect }) => ({
  ...produtoPublico(row), imagemUrl: row.produto.imageUrl, categoriaId: row.produto.categoryId, versao: row.produto.version, estado: editorialPublico[row.produto.status],
  editorialSummary: row.produto.editorialSummary, specs: row.produto.specs, pros: row.produto.pros,
  contras: row.produto.contras, checks: row.produto.checks, tags: row.produto.tags,
});
export async function adminProdutos(input: z.input<typeof paginacao> = {}) {
  return painel(async (tx) => {
    const { pagina } = validar(paginacao, input);
    const [total] = await tx.select({ total: count() }).from(products);
    const rows = await tx.select(camposProduto).from(products).innerJoin(categories, eq(products.categoryId, categories.id))
      .orderBy(desc(products.updatedAt), products.id).limit(tamanhoPagina).offset(offset(pagina));
    return { itens: rows.map(produtoAdmin), pagina, total: total.total };
  });
}

export async function adminCategorias() { return painel(listarCategorias); }

export async function adminProduto(id: string) {
  return painel(async (tx) => {
    const valor = validar(uuid, id);
    const [produto] = await tx.select(camposProduto).from(products).innerJoin(categories, eq(products.categoryId, categories.id)).where(eq(products.id, valor)).limit(1);
    if (!produto) falha("NAO_ENCONTRADO");
    const variantes = await tx.select().from(productVariants).where(eq(productVariants.productId, valor)).orderBy(productVariants.name, productVariants.id);
    return { ...produtoAdmin(produto), variantes: variantes.map(variantePublica), categorias: await listarCategorias(tx) };
  });
}

function ofertaAdmin({ oferta: o, loja: l, produto: p, variante: v }: ContextoOferta) {
  return { id: o.id, versao: o.version, estado: estadosOferta[o.status], varianteId: o.variantId, lojaId: o.storeId,
    variante: variantePublica(v), loja: { id: l.id, nome: l.name, slug: l.identifier, ativa: l.isActive }, produto: { id: p.id, titulo: p.title, slug: p.slug },
    anuncioRef: o.listingId, vendedorRef: o.seller, urlAfiliada: o.affiliateUrl, rotuloAfiliado: o.affiliateLabel,
    couponCode: o.couponCode, couponNote: o.couponNote, couponExpiresAt: iso(o.couponExpiresAt),
    installmentsMax: o.installmentsMax, installmentCents: o.installmentCents, availability: o.availability, lastCheckedAt: iso(o.lastCheckedAt),
    publicadoEm: iso(o.publishedAt), encerradoEm: iso(o.endedAt) };
}

export async function adminOfertas(input: z.input<typeof filtrosOfertas> = {}) {
  return painel(async (tx) => {
    const { pagina, estado } = validar(filtrosOfertas, input);
    const where = estado ? eq(offers.status, estadoBanco[estado]) : undefined;
    const [total] = await tx.select({ total: count() }).from(offers).where(where);
    const rows = await contextoOfertas(tx).where(where).orderBy(desc(offers.updatedAt), offers.id).limit(tamanhoPagina).offset(offset(pagina));
    const lojas = await tx.select({ id: stores.id, nome: stores.name, ativa: stores.isActive }).from(stores).orderBy(stores.name, stores.id);
    const variantes = await tx.select({ id: productVariants.id, nome: productVariants.name, produtoId: products.id, produtoTitulo: products.title })
      .from(productVariants).innerJoin(products, eq(products.id, productVariants.productId)).orderBy(products.title, productVariants.name, productVariants.id);
    return { itens: rows.map(ofertaAdmin), pagina, total: total.total, lojas, variantes };
  });
}

export async function adminOferta(id: string) {
  return painel(async (tx) => {
    const valor = validar(uuid, id);
    const contexto = await contextoOferta(tx, valor);
    if (!contexto) falha("NAO_ENCONTRADO");
    const fontes = fontesDePreco(contexto.loja.pricePolicy)?.fontes.filter((f) => f.permiteArmazenar) ?? [];
    const exibiveis = fontes.filter((f) => f.permiteExibir).map((f) => f.fonteRef);
    const observacoes = exibiveis.length ? await tx.select().from(priceObservations).where(and(eq(priceObservations.offerId, valor), inArray(priceObservations.sourceReference, exibiveis)))
      .orderBy(desc(priceObservations.observedAt), priceObservations.id).limit(tamanhoPagina) : [];
    const eventos = await tx.select().from(moderationEvents).where(and(eq(moderationEvents.entityType, "oferta"), eq(moderationEvents.entityId, valor)))
      .orderBy(desc(moderationEvents.createdAt), moderationEvents.id).limit(tamanhoPagina);
    const oferta = ofertaAdmin(contexto);
    return { ...oferta, destinos: destinosOferta(oferta.estado), fontes,
      observacoes: observacoes.map((o) => ({ id: o.id, observadoEm: iso(o.observedAt), centavos: o.amountCents, moeda: o.currency,
        fonteRef: o.sourceReference, origemId: o.sourceRecordId, condicao: o.conditions, freteCentavos: o.shippingCents })),
      eventos: eventos.map((e) => ({ id: e.id, acao: e.action, motivo: e.reason, ocorridoEm: iso(e.createdAt) })) };
  });
}

export type ProdutoAdmin = Awaited<ReturnType<typeof adminProduto>>;
export type ProdutoAdminItem = Awaited<ReturnType<typeof adminProdutos>>["itens"][number];
export type OfertaAdmin = Awaited<ReturnType<typeof adminOferta>>;
export type OfertaAdminItem = Awaited<ReturnType<typeof adminOfertas>>["itens"][number];

const guiaAdmin = (g: typeof guides.$inferSelect) => ({ ...resumoGuia(g), estado: editorialPublico[g.status], versao: g.version });
export async function adminGuias(input: z.input<typeof filtrosGuias> = {}) {
  return painel(async (tx) => {
    const { pagina, id } = validar(filtrosGuias, input);
    const [g] = id ? await tx.select().from(guides).where(eq(guides.id, id)) : [];
    if (id && !g) falha("NAO_ENCONTRADO");
    const [total] = await tx.select({ total: count() }).from(guides);
    const lista = await tx.select().from(guides).orderBy(desc(guides.updatedAt), guides.id).limit(tamanhoPagina).offset(offset(pagina));
    const itens = g ? await tx.select({ produtoId: guideProducts.productId, posicao: guideProducts.position, nota: guideProducts.note })
      .from(guideProducts).where(eq(guideProducts.guideId, g.id)).orderBy(guideProducts.position, guideProducts.productId) : [];
    const opcoes = await tx.select({ id: products.id, titulo: products.title, estado: products.status }).from(products).orderBy(products.title, products.id);
    return { itens: lista.map(guiaAdmin), pagina, total: total.total, guia: g ? { ...guiaAdmin(g), conteudo: g.content, itens } : null,
      produtos: opcoes.map((p) => ({ ...p, estado: editorialPublico[p.estado] })) };
  });
}

export async function adminRevisao(input: z.input<typeof filtrosRevisao> = {}) {
  return painel(async (tx) => {
    const { pagina, tipo } = validar(filtrosRevisao, input);
    const fila = tx.$with("fila").as(tx.select({ id: productSuggestions.id, tipo: sql<"sugestao" | "aviso">`'sugestao'::text`.as("tipo"), criadoEm: productSuggestions.createdAt }).from(productSuggestions)
      .where(tipo === "aviso" ? sql`false` : eq(productSuggestions.status, "pending"))
      .unionAll(tx.select({ id: offerReports.offerId, tipo: sql<"sugestao" | "aviso">`'aviso'::text`.as("tipo"), criadoEm: sql<Date>`min(${offerReports.createdAt})`.as("created_at") })
        .from(offerReports).where(tipo === "sugestao" ? sql`false` : avisoPendente).groupBy(offerReports.offerId)));
    const [total] = await tx.with(fila).select({ total: count() }).from(fila);
    const rows = await tx.with(fila).select({ id: fila.id, tipo: fila.tipo }).from(fila).orderBy(fila.criadoEm, fila.id, fila.tipo).limit(tamanhoPagina).offset(offset(pagina));
    const sugestaoIds = rows.filter((r) => r.tipo === "sugestao").map((r) => r.id);
    const ofertaIds = rows.filter((r) => r.tipo === "aviso").map((r) => r.id);
    const sugestoes = sugestaoIds.length ? await tx.select().from(productSuggestions).where(inArray(productSuggestions.id, sugestaoIds)) : [];
    const avisos = ofertaIds.length ? await tx.select().from(offerReports).where(and(avisoPendente, inArray(offerReports.offerId, ofertaIds))).orderBy(offerReports.createdAt, offerReports.id) : [];
    const itens = rows.map((row) => {
      if (row.tipo === "sugestao") {
        const s = sugestoes.find((s) => s.id === row.id)!;
        return { tipo: "sugestao" as const, id: s.id, ids: [s.id], descricao: s.description, url: s.suggestedUrl, criadoEm: iso(s.createdAt) };
      }
      const grupo = avisos.filter((a) => a.offerId === row.id);
      return { tipo: "aviso" as const, id: row.id, ofertaId: row.id, ids: grupo.map((a) => a.id),
        avisos: grupo.map((a) => ({ id: a.id, motivo: a.reason, criadoEm: iso(a.createdAt) })) };
    });
    return { itens, pagina, total: total.total };
  });
}
