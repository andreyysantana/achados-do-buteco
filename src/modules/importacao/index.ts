import "server-only";
import { coletarHtml } from "./coleta";
import { extrairPagina } from "./extrator";
import { resolverReferenciaColeta, type PoliticaColeta } from "./url";

export { normalizarUrlColeta, type PoliticaColeta } from "./url";

export async function extrairPorUrl(url: string, politica: PoliticaColeta, identidade?: { sku?: string; vendedor?: string }) {
  return (await coletarExtracao(url, politica, identidade)).extracao;
}

export async function coletarExtracao(url: string, politica: PoliticaColeta, identidade?: { sku?: string; vendedor?: string; exigirUrlAnuncio?: boolean }) {
  const pagina = await coletarHtml(url, politica);
  return { urlFinal: pagina.url, extracao: extrairPagina(pagina.html, { ...identidade, url: pagina.url,
    resolverUrl: (referencia) => resolverReferenciaColeta(referencia, pagina.url, politica) }) };
}
