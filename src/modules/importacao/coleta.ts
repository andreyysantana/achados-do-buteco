import "server-only";
import { Resolver } from "node:dns/promises";
import { isIP, type LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";
import { ErroContrato, falha } from "../contratos";
import { lerCorpoLimitado } from "../seguranca/corpo-http";
import { normalizarUrlColeta, resolverReferenciaColeta, type PoliticaColeta } from "./url";

const htmlMaxBytes = 2 * 1024 * 1024;
const redirects = new Set([301, 302, 303, 307, 308]);
const globalV6 = ipaddr.IPv6.parse("2000::");
const specialV6 = ipaddr.IPv6.parse("2001::");
const docsV6 = ipaddr.IPv6.parse("3fff::");

function ipPublico(ip: string) {
  // O IP virtual da plataforma Azure é numerado como público, mas é local à VM.
  if (!isIP(ip) || ip.includes("%") || ip === "168.63.129.16") return false;
  const addr = ipaddr.parse(ip);
  if (addr.range() !== "unicast") return false;
  if (addr instanceof ipaddr.IPv6) {
    return addr.match(globalV6, 3) && !addr.match(specialV6, 23) && !addr.match(docsV6, 20);
  }
  return true;
}

async function resolverIps(host: string, signal: AbortSignal) {
  const resolver = new Resolver();
  const cancelar = () => resolver.cancel();
  const familia = (promise: Promise<string[]>) => promise.catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENODATA") return [];
    throw error;
  });
  signal.throwIfAborted();
  signal.addEventListener("abort", cancelar, { once: true });
  try {
    const [v4, v6] = await Promise.all([familia(resolver.resolve4(host)), familia(resolver.resolve6(host))]);
    return [...v4, ...v6];
  } finally {
    signal.removeEventListener("abort", cancelar);
    cancelar();
  }
}

function lookupFixado(host: string, ips: string[]): LookupFunction {
  if (!ips.length || ips.some((ip) => !ipPublico(ip))) falha("REGRA_INVALIDA");
  const enderecos = ips.map((address) => ({ address, family: isIP(address) }));
  return (hostname, options, callback) => {
    const disponiveis = hostname === host ? enderecos.filter(({ family }) => !options.family || family === options.family) : [];
    const primeiro = disponiveis[0];
    if (!primeiro) return callback(new Error("REGRA_INVALIDA"), "", 0);
    if (options.all) return callback(null, disponiveis);
    return callback(null, primeiro.address, primeiro.family);
  };
}

/** Não encaminha headers do usuário. Cada salto tem dispatcher próprio e DNS fixado. */
export async function coletarHtml(entrada: string, politica: PoliticaColeta) {
  let url = normalizarUrlColeta(entrada, politica);
  const signal = AbortSignal.timeout(8000);
  try {
    for (let saltos = 0; ; saltos++) {
      const host = new URL(url).hostname;
      const ips = await resolverIps(host, signal);
      const dispatcher = new Agent({ connect: { lookup: lookupFixado(host, ips), timeout: 5000, rejectUnauthorized: true },
        maxHeaderSize: 16 * 1024 });
      try {
        const resposta = await fetch(url, { dispatcher, signal, redirect: "manual", credentials: "omit",
          headers: { accept: "text/html, application/xhtml+xml", "accept-encoding": "identity" } });
        if (redirects.has(resposta.status)) {
          const location = resposta.headers.get("location");
          if (!location || saltos === 3) falha("REGRA_INVALIDA");
          url = resolverReferenciaColeta(location, url, politica);
          continue;
        }
        const mime = resposta.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
        const encoding = resposta.headers.get("content-encoding")?.trim().toLowerCase();
        if (!resposta.ok || (mime !== "text/html" && mime !== "application/xhtml+xml") || (encoding && encoding !== "identity")) {
          falha("INDISPONIVEL");
        }
        const html = await lerCorpoLimitado(resposta, htmlMaxBytes);
        signal.throwIfAborted();
        return { url, html };
      } finally {
        await dispatcher.destroy();
      }
    }
  } catch (error) {
    if (error instanceof ErroContrato) throw error;
    falha("INDISPONIVEL");
  }
}
