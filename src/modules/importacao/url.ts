import "server-only";
import { isIP } from "node:net";
import { falha, urlHttps } from "../contratos";
import { destinoPermitido } from "../ofertas/regras";

// O consumidor resolve a loja do banco e o perfil de coleta da configuração do servidor.
export type PoliticaColeta = Readonly<{
  isActive: boolean;
  allowedHosts: readonly string[];
  perfil?: Readonly<{ hosts: readonly string[]; removerTracking?: readonly string[] }>;
}>;

const caracteresProibidos = /[\s\\\u0000-\u001f\u007f]/;
const sufixoLocal = /(?:^|\.)(?:localhost|local|internal|lan|localdomain|home\.arpa|onion|invalid)$/;
const paramSensivel = /(?:^|[_-])(?:token|secret|password|passwd|senha|credential|auth|authorization|signature|assinatura|session|sig|api[_-]?key|access[_-]?key|jwt|code|key)(?:$|[_-])/i;

export function normalizarUrlColeta(entrada: string, politica: PoliticaColeta) {
  if (!urlHttps.safeParse(entrada).success || !politica.isActive || !politica.perfil) falha("REGRA_INVALIDA");
  // WHATWG descarta :443 antes que URL.port possa detectá-la.
  const autoridade = /^https:\/\/([^/?#]+)/i.exec(entrada)?.[1];
  if (!autoridade || autoridade.includes(":")) falha("REGRA_INVALIDA");
  const url = new URL(entrada);
  const host = url.hostname;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(host) ||
    host.length > 253 || isIP(host) || sufixoLocal.test(host) ||
    !destinoPermitido(entrada, politica.allowedHosts) || !destinoPermitido(entrada, politica.perfil.hosts)) {
    falha("REGRA_INVALIDA");
  }
  url.hash = "";
  // Mantém a codificação, a ordem e os valores dos parâmetros não removidos.
  if (url.search) {
    const tracking = new Set(politica.perfil.removerTracking);
    const restantes = url.search.slice(1).split("&").filter((par) => {
      const chave = new URLSearchParams(par).keys().next().value ?? "";
      if (paramSensivel.test(chave) || /^x-(?:amz|goog)-/i.test(chave)) falha("REGRA_INVALIDA");
      return !tracking.has(chave);
    });
    url.search = restantes.join("&");
  }
  if (Buffer.byteLength(url.href) > 2048) falha("REGRA_INVALIDA");
  return url.href;
}

export function resolverReferenciaColeta(referencia: string, atual: string, politica: PoliticaColeta) {
  if (!referencia || caracteresProibidos.test(referencia)) falha("REGRA_INVALIDA");
  if (referencia.startsWith("//")) return normalizarUrlColeta(`https:${referencia}`, politica);
  if (/^[a-z][a-z\d+.-]*:/i.test(referencia)) return normalizarUrlColeta(referencia, politica);
  return normalizarUrlColeta(new URL(referencia, atual).href, politica);
}
