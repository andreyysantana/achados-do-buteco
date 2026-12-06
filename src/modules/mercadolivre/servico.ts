import "server-only";
import { z } from "zod";
import { buscarProduto, buscarProdutos, type ProdutoApiML } from "./cliente-api";
import type { ConfigML } from "./config";
import { discountPercent } from "./desconto";
import { extrairPublico, type ExtraidoPublico } from "./extrair-publico";
import { urlMlValida } from "./hosts";
import { lerConfigMl } from "./config";
import type { DadosML } from "./tipos";

const catalogIdValido = z.string().regex(/^MLB\d{6,20}$/i).transform((v) => v.toUpperCase());

const manualSchema = z.strictObject({
  title: z.string().trim().min(1).max(160).optional(),
  // Precos em centavos, mesma unidade do restante do catalogo.
  price: z.number().int().positive().max(2_147_483_647).optional(),
  originalPrice: z.number().int().positive().max(2_147_483_647).optional(),
  image: z.string().max(2048).optional(),
  images: z.array(z.string().max(2048)).max(12).optional(),
  description: z.string().max(1000).optional(),
  productUrl: z.string().max(2048).optional(),
});

export const entradaLookup = z.strictObject({
  url: z.string().max(2048).optional(),
  catalogId: z.string().max(80).optional(),
  q: z.string().trim().min(1).max(200).optional(),
  manual: manualSchema.optional(),
}).refine((v) => v.url !== undefined || v.catalogId !== undefined || v.q !== undefined, {
  message: "Informe url, catalogId ou q.",
});

export type EntradaLookup = z.input<typeof entradaLookup>;

function catalogIdDeUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const achado = /\/(MLB\d{6,20})(?:[/?#-]|$)/i.exec(url);
  if (!achado) return undefined;
  const parsed = catalogIdValido.safeParse(achado[1]);
  return parsed.success ? parsed.data : undefined;
}

const urlHttpsSegura = (valor: unknown): string | null => {
  if (typeof valor !== "string" || valor.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(valor)) return null;
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

function mapearProdutoApi(produto: ProdutoApiML): DadosML {
  const imagens = (produto.pictures ?? [])
    .map((foto) => urlHttpsSegura(foto.secure_url ?? foto.url))
    .filter((url): url is string => url !== null);
  const atributos = produto.attributes ?? [];
  // Exige BRL explicito: sem moeda declarada nao inferimos preco.
  const moeda = atributos.find((attr) => /currency|moeda/i.test(`${attr.id ?? ""} ${attr.name ?? ""}`))?.value_name;
  const precos = moeda && /^BRL$/i.test(moeda.trim())
    ? atributos
      .filter((attr) => /price|preco/i.test(`${attr.id ?? ""} ${attr.name ?? ""}`) && !/currency|moeda/i.test(`${attr.id ?? ""} ${attr.name ?? ""}`))
      .map((attr) => Number((attr.value_name ?? "").replace(/[^0-9.]/g, "")))
      .filter((valor) => Number.isFinite(valor) && valor > 0)
    : [];
  const priceCents = precos.length ? Math.round(precos[0] * 100) : undefined;
  const productUrl = urlMlValida(produto.permalink) ?? undefined;
  return {
    ...(produto.name && { title: produto.name }),
    ...(priceCents && { price: priceCents }),
    ...(produto.descriptions?.[0] && { description: produto.descriptions[0] }),
    ...(imagens.length && { image: imagens[0], images: imagens }),
    ...(productUrl && { productUrl }),
    catalogId: produto.id.toUpperCase(),
  };
}

function mapearPublico(extraido: ExtraidoPublico): DadosML {
  return {
    ...(extraido.title && { title: extraido.title }),
    ...(extraido.priceCents && { price: extraido.priceCents }),
    ...(extraido.description && { description: extraido.description }),
    ...(extraido.image && { image: extraido.image }),
    ...(extraido.images && { images: extraido.images }),
    ...(extraido.productUrl && { productUrl: extraido.productUrl }),
  };
}

function mesclar(base: DadosML, extra: DadosML): DadosML {
  const resultado: DadosML = { ...base };
  for (const [chave, valor] of Object.entries(extra) as [keyof DadosML, unknown][]) {
    if (valor == null) continue;
    if (Array.isArray(valor) && valor.length === 0) continue;
    if (resultado[chave] == null) (resultado as Record<string, unknown>)[chave] = valor;
  }
  return resultado;
}

function normalizar(dados: DadosML): DadosML {
  const productUrl = urlMlValida(dados.productUrl) ?? undefined;
  const image = urlHttpsSegura(dados.image) ?? undefined;
  const images = (dados.images ?? []).map((url) => urlHttpsSegura(url)).filter((url): url is string => url !== null);
  const price = typeof dados.price === "number" && dados.price > 0 ? dados.price : null;
  const originalPrice = typeof dados.originalPrice === "number" && dados.originalPrice > 0 ? dados.originalPrice : null;
  const percentual = discountPercent(price, originalPrice);
  return {
    title: dados.title?.trim() || null,
    price,
    originalPrice,
    discountPercent: percentual,
    image: image ?? null,
    images: images.length ? [...new Set(images)] : null,
    description: dados.description?.trim() || null,
    productUrl: productUrl ?? null,
    catalogId: dados.catalogId ?? null,
  };
}

export type ResultadoLookup = { dados: DadosML; fonte: "catalogo" | "publico" | "manual" | "vazio" };

function configEfetiva(config?: ConfigML): ConfigML {
  const lida = config ?? lerConfigMl();
  if (!lida.habilitada) return { habilitada: true, oauthConfigurado: false, clientId: null, clientSecret: null,
    redirectUri: null, siteId: "MLB", tokenKey: null, cacheTtlSegundos: 3600 } as ConfigML;
  return lida;
}
// Orquestra Catalogo (OAuth) -> pagina publica -> manual. Falhas de fonte nao
// sao fatais: segue para a proxima camada e devolve o que houver. Nunca gera
// link de afiliado — productUrl e sempre o permalink publico validado.
// Sem OAuth configurado (ML_CLIENT_ID/SECRET ausentes), a Camada 1 e pulada e
// o fluxo usa apenas a pagina publica + manual.
export async function consultarMercadoLivre(
  entrada: z.output<typeof entradaLookup>,
  configEntrada?: ConfigML,
): Promise<ResultadoLookup> {
  const config = configEfetiva(configEntrada);
  const oauth = config.oauthConfigurado;
  let dados: DadosML = {};
  let fonte: ResultadoLookup["fonte"] = "vazio";

  const catalogId = entrada.catalogId ? catalogIdValido.safeParse(entrada.catalogId) : undefined;
  const idCatalogo = catalogId?.success ? catalogId.data : catalogIdDeUrl(entrada.url);

  if (oauth && idCatalogo) {
    try {
      const produto = await buscarProduto(config, idCatalogo);
      if (produto) {
        dados = mesclar(dados, mapearProdutoApi(produto));
        fonte = "catalogo";
      }
    } catch {
      // Sem token ou falha do catalogo: cai para a pagina publica.
    }
  }

  // Busca textual opcional: usa o melhor resultado apenas para completar lacunas.
  if (oauth && entrada.q && !idCatalogo) {
    try {
      const [melhor] = await buscarProdutos(config, entrada.q);
      if (melhor) {
        dados = mesclar(dados, mapearProdutoApi(melhor));
        if (fonte === "vazio") fonte = "catalogo";
      }
    } catch {
      // Busca e complementar; ausencia nao impede as demais camadas.
    }
  }

  if (entrada.url) {
    try {
      const extraido = await extrairPublico(entrada.url, { ttlSegundos: config.cacheTtlSegundos });
      if (extraido) {
        dados = mesclar(dados, mapearPublico(extraido));
        if (fonte === "vazio") fonte = "publico";
      }
    } catch {
      // Pagina publica indisponivel: segue para manual.
    }
  }

  if (entrada.manual) {
    const manual = entrada.manual;
    const extra: DadosML = {
      ...(manual.title && { title: manual.title }),
      ...(manual.price && { price: manual.price }),
      ...(manual.originalPrice && { originalPrice: manual.originalPrice }),
      ...(manual.image && { image: manual.image }),
      ...(manual.images && { images: manual.images }),
      ...(manual.description && { description: manual.description }),
      ...(manual.productUrl && { productUrl: manual.productUrl }),
    };
    dados = mesclar(dados, extra);
    if (Object.keys(extra).length) fonte = "manual";
  }

  const normalizado = normalizar(dados);
  return { dados: normalizado, fonte };
}
