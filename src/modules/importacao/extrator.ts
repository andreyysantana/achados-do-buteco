import "server-only";
import { load } from "cheerio";
import { falha, inteiroPositivo } from "../contratos";
import { chaveSpec, extracaoV1, parcelasExplicitas, textoEditorial } from "./contratos";

type No = Record<string, unknown>;
const objeto = (v: unknown): No | undefined => v && typeof v === "object" && !Array.isArray(v) ? v as No : undefined;
const lista = (v: unknown): unknown[] => Array.isArray(v) ? v : v == null ? [] : [v];
const termo = (v: unknown) => typeof v === "string" ? v.replace(/^https?:\/\/schema\.org\//i, "") : undefined;
const tipo = (no: No, nome: string) => lista(no["@type"]).some((v) => termo(v) === nome);
const unico = <T>(valores: T[]) => valores.length && new Set(valores).size === 1 ? valores[0] : undefined;
const limpo = (v: unknown, max: number) => {
  if (typeof v !== "string") return;
  const parsed = textoEditorial(max).safeParse(v.replace(/\s+/gu, " "));
  if (parsed.success) return parsed.data;
};

function centavos(v: unknown) {
  if (typeof v !== "string" && typeof v !== "number") return;
  // Schema.org usa decimal com ponto. Sem arredondar ou interpretar separadores ambíguos.
  const partes = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(v).trim());
  if (!partes) return;
  const parsed = inteiroPositivo.safeParse(Number(partes[1]) * 100 + Number((partes[2] ?? "").padEnd(2, "0")));
  if (parsed.success) return parsed.data;
}

type Contexto = {
  url: string;
  resolverUrl: (referencia: string) => string;
  sku?: string;
  vendedor?: string;
  exigirUrlAnuncio?: boolean;
};

function corresponde(valor: unknown, ctx: Contexto) {
  if (typeof valor !== "string") return false;
  try { return ctx.resolverUrl(valor) === ctx.url; }
  catch { return false; }
}

export function extrairPagina(html: string, ctx: Contexto) {
  if (Buffer.byteLength(html) > 2 * 1024 * 1024) falha("INDISPONIVEL");
  const $ = load(html, { scriptingEnabled: false });
  const nos: No[] = [];
  let visitados = 0;
  const visitar = (v: unknown, nivel = 0) => {
    if (++visitados > 2048 || nivel > 16) falha("REGRA_INVALIDA");
    for (const item of lista(v)) {
      if (++visitados > 2048) falha("REGRA_INVALIDA");
      const no = objeto(item);
      if (!no) continue;
      nos.push(no);
      if (no["@graph"] != null) visitar(no["@graph"], nivel + 1);
      if (no.hasVariant != null) visitar(no.hasVariant, nivel + 1);
      if (no.mainEntity != null) visitar(no.mainEntity, nivel + 1);
    }
  };
  $('script[type="application/ld+json"]').each((_, script) => {
    let json: unknown;
    try { json = JSON.parse($(script).text()); } catch { return; }
    visitar(json);
  });

  const vendedores = (oferta: No) => limpo(objeto(oferta.seller)?.name ?? oferta.seller, 200);
  const produtos = nos.filter((no) => tipo(no, "Product"));
  const compativeis = produtos.filter((no) => (no.url == null || corresponde(no.url, ctx)) &&
    (ctx.sku === undefined || limpo(no.sku, 200) === ctx.sku));
  const identificados = compativeis.filter((no) => corresponde(no.url, ctx));
  const produto = identificados.length === 1 ? identificados[0] :
    compativeis.length === 1 && (produtos.length === 1 || ctx.sku !== undefined) ? compativeis[0] : undefined;
  const og = (nome: string) => $(`head meta[property="og:${nome}"]`).toArray().map((el) => $(el).attr("content"));
  const urlsOg = og("url");
  const podeUsarOg = produtos.length <= 1 && (!produtos.length || produto) && ctx.sku === undefined && ctx.vendedor === undefined &&
    urlsOg.every((url) => corresponde(url, ctx)) && /^(?:product)?$/i.test(unico(og("type")) ??
      (og("type").length ? "incompativel" : ""));
  const campo = (ld: unknown, nome: string, max: number) => {
    if (ld != null) return limpo(ld, max);
    if (podeUsarOg) return unico(og(nome).map((v) => limpo(v, max)));
  };
  const titulo = campo(produto?.name, "title", 160);
  const descricao = campo(produto?.description, "description", 1000);
  const sku = limpo(produto?.sku, 200);

  const pares = new Map<string, string | undefined>();
  for (const item of lista(produto?.additionalProperty)) {
    const prop = objeto(item);
    if (!prop || (prop["@type"] != null && !tipo(prop, "PropertyValue"))) continue;
    const chave = chaveSpec.safeParse(limpo(prop.name, 60));
    if (!chave.success) continue;
    const unidade = limpo(prop.unitText, 40);
    const bruto = typeof prop.value === "number" ? String(prop.value) : prop.value;
    const valor = prop.unitText == null ? limpo(bruto, 200) :
      typeof bruto === "string" && unidade ? limpo(`${bruto} ${unidade}`, 200) : undefined;
    pares.set(chave.data, !pares.has(chave.data) || pares.get(chave.data) === valor ? valor : undefined);
  }
  const specs = Object.fromEntries([...pares].filter(([, valor]) => valor !== undefined).slice(0, 40));

  const refs = new Map<string, No | undefined>();
  for (const no of nos) {
    const id = no["@id"];
    if (typeof id === "string" && tipo(no, "Offer")) refs.set(id, refs.has(id) ? undefined : no);
  }

  const ofertas = lista(produto?.offers).map((v) => {
    const no = objeto(v);
    const ref = typeof v === "string" ? v : no?.["@id"];
    if (typeof ref !== "string" || (no && Object.keys(no).length > 1)) return no;
    return refs.get(ref);
  });
  const elegiveis = ofertas.filter((no): no is No => !!no && tipo(no, "Offer") && !tipo(no, "AggregateOffer") &&
    (no.url == null || corresponde(no.url, ctx)) &&
    (ctx.vendedor === undefined || vendedores(no) === ctx.vendedor) &&
    (no.itemOffered == null || (objeto(no.itemOffered)?.sku != null && sku !== undefined && objeto(no.itemOffered)?.sku === sku) ||
      (typeof produto?.["@id"] === "string" && objeto(no.itemOffered)?.["@id"] === produto["@id"])));
  const selecionada = elegiveis.length === 1 && (ofertas.length === 1 || ofertas.every((no) => no && tipo(no, "Offer") && !tipo(no, "AggregateOffer") &&
    (no === elegiveis[0] || (no.url != null && !corresponde(no.url, ctx)) ||
      (ctx.vendedor !== undefined && vendedores(no) !== undefined && vendedores(no) !== ctx.vendedor)))) ? elegiveis[0] : undefined;
  let oferta;
  if (selecionada && (!ctx.exigirUrlAnuncio || corresponde(selecionada.url, ctx) || corresponde(produto?.url, ctx))) {
    const moeda = typeof selecionada.priceCurrency === "string" ? selecionada.priceCurrency.trim().toUpperCase() : undefined;
    const valor = moeda === "BRL" ? centavos(selecionada.price) : undefined;
    const disponibilidade = termo(selecionada.availability);
    // Um meio de pagamento aceito pela loja não prova a condição do preço.
    const especificacoes = lista(selecionada.priceSpecification).map(objeto).filter((v): v is No => v !== undefined);
    const nomes = ["Pix", "Boleto", "Cash", "CashPayment", "À vista"];
    const pagamento = valor === undefined ? undefined : unico(especificacoes
      .filter((e) => e.priceCurrency === "BRL" && e.numberOfInstallments == null && centavos(e.price) === valor && nomes.includes(termo(e.name) ?? ""))
      .map((e) => termo(e.name)));
    const condicao = pagamento === "Pix" ? "pix" : pagamento === "Boleto" ? "boleto" :
      pagamento === "Cash" || pagamento === "CashPayment" ? "dinheiro" : pagamento === "À vista" ? "a-vista" : undefined;
    let max = 0;
    let valores = new Set<number>();
    for (const e of especificacoes) {
      if (!pagamento || e.name !== `Parcela ${pagamento}` || e.priceCurrency !== "BRL") continue;
      const plano = parcelasExplicitas.safeParse({ max: e.numberOfInstallments, installmentCents: centavos(e.price) });
      if (!plano.success || plano.data.max < max) continue;
      if (plano.data.max > max) { max = plano.data.max; valores = new Set(); }
      valores.add(plano.data.installmentCents);
    }
    oferta = { ...(valor && { preco: { moeda: "BRL", centavos: valor } }),
      disponibilidade: disponibilidade === "InStock" ? "in_stock" :
        disponibilidade === "OutOfStock" || disponibilidade === "SoldOut" ? "out_of_stock" : "unknown",
      ...(vendedores(selecionada) && { vendedor: vendedores(selecionada) }), ...(condicao && { condicao }),
      ...(valores.size === 1 && { parcelas: { max, installmentCents: [...valores][0] } }) };
  }
  if (!titulo && !descricao && !sku && !Object.keys(specs).length &&
    (!oferta || (!oferta.preco && oferta.disponibilidade === "unknown" && !oferta.vendedor && !oferta.condicao))) {
    falha("REGRA_INVALIDA");
  }

  const evidencias = [];
  if (titulo) evidencias.push({ campo: "titulo", texto: titulo });
  if (descricao) evidencias.push({ campo: "descricao", texto: descricao });
  for (const [chave, texto] of Object.entries(specs)) evidencias.push({ campo: "spec", chave, texto });
  return extracaoV1.parse({ fatos: { ...(titulo && { titulo }), ...(descricao && { descricao }), ...(sku && { sku }),
    ...(Object.keys(specs).length && { specs }), ...(oferta && { oferta }) },
  evidencias: evidencias.map((evidencia, i) => ({ id: `e${i + 1}`, ...evidencia })) });
}
