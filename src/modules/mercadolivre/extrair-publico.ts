import "server-only";
import { load } from "cheerio";
import { coletarHtml } from "../importacao/coleta";
import { extrairPagina } from "../importacao/extrator";
import { resolverReferenciaColeta } from "../importacao/url";
import { urlMlValida, politicaMl } from "./hosts";

export type ExtraidoPublico = {
  productUrl: string;
  title?: string;
  priceCents?: number;
  availability?: "in_stock" | "out_of_stock" | "unknown";
  description?: string;
  image?: string;
  images?: string[];
};

type CacheItem = { valor: ExtraidoPublico | null; expira: number };
const cache = new Map<string, CacheItem>();
const cacheMax = 500;

const imagemValida = (valor: unknown): string | undefined => {
  if (typeof valor !== "string" || valor.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(valor)) return undefined;
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
};

function extrairImagens(html: string) {
  const $ = load(html, { scriptingEnabled: false });
  const coletadas: string[] = [];
  const og = $('head meta[property="og:image"]').attr("content");
  const ogUrl = imagemValida(og);
  if (ogUrl) coletadas.push(ogUrl);
  $('script[type="application/ld+json"]').each((_, script) => {
    let json: unknown;
    try {
      json = JSON.parse($(script).text());
    } catch {
      return;
    }
    const visitar = (valor: unknown, nivel = 0) => {
      if (nivel > 8 || valor == null) return;
      if (Array.isArray(valor)) {
        for (const item of valor) visitar(item, nivel + 1);
        return;
      }
      if (typeof valor !== "object") return;
      const no = valor as Record<string, unknown>;
      const tipos = Array.isArray(no["@type"]) ? no["@type"] : [no["@type"]];
      if (tipos.some((tipo) => typeof tipo === "string" && /(?:^|\/)Product$/i.test(tipo))) {
        const imagens = Array.isArray(no.image) ? no.image : no.image != null ? [no.image] : [];
        for (const imagem of imagens) {
          const url = imagemValida(typeof imagem === "string" ? imagem : (imagem as { url?: unknown })?.url);
          if (url) coletadas.push(url);
        }
      }
      visitar(no["@graph"], nivel + 1);
    };
    visitar(json);
  });
  const unicas = [...new Set(coletadas)].slice(0, 12);
  return { image: unicas[0], images: unicas.length ? unicas : undefined };
}

// Camada 2: nunca lanca. Falha de coleta, extracao ou host vira cache nulo.
export async function extrairPublico(entrada: string, options: { ttlSegundos: number; agora?: number }): Promise<ExtraidoPublico | null> {
  const alvo = urlMlValida(entrada);
  if (!alvo) return null;
  const agora = options.agora ?? Date.now();
  const emCache = cache.get(alvo);
  if (emCache && emCache.expira > agora) return emCache.valor;

  let valor: ExtraidoPublico | null = null;
  try {
    const politica = politicaMl();
    const pagina = await coletarHtml(alvo, politica);
    const productUrl = urlMlValida(pagina.url);
    if (productUrl) {
      const extracao = extrairPagina(pagina.html, {
        url: pagina.url,
        resolverUrl: (referencia) => resolverReferenciaColeta(referencia, pagina.url, politica),
      });
      const fatos = extracao.fatos;
      const imagens = extrairImagens(pagina.html);
      valor = {
        productUrl,
        ...(fatos.titulo && { title: fatos.titulo }),
        ...(fatos.oferta?.preco && { priceCents: fatos.oferta.preco.centavos }),
        ...(fatos.oferta && { availability: fatos.oferta.disponibilidade }),
        ...(fatos.descricao && { description: fatos.descricao }),
        ...imagens,
      };
    }
  } catch {
    valor = null;
  }

  if (cache.size >= cacheMax) cache.delete(cache.keys().next().value!);
  cache.set(alvo, { valor, expira: agora + Math.max(1, options.ttlSegundos) * 1000 });
  return valor;
}

export function limparCachePublico() {
  cache.clear();
}
