import { z } from "zod";
import { falha, urlHttps } from "../contratos";

export const estadosOferta = { draft: "rascunho", active: "ativa", under_review: "em_revisao", ended: "encerrada" } as const;
export type EstadoBanco = keyof typeof estadosOferta;
export type EstadoOferta = (typeof estadosOferta)[EstadoBanco];
export const estadoOferta = z.enum(["rascunho", "ativa", "em_revisao", "encerrada"]);
export const estadoBanco = { rascunho: "draft", ativa: "active", em_revisao: "under_review", encerrada: "ended" } as const;
const arestas: Record<EstadoOferta, readonly EstadoOferta[]> = {
  rascunho: ["ativa"], ativa: ["em_revisao", "encerrada"], em_revisao: ["ativa", "encerrada"], encerrada: [],
};
export const destinosOferta = (origem: EstadoOferta) => arestas[origem];
export function validarTransicao(origem: EstadoOferta, destino: EstadoOferta) {
  if (!destinosOferta(origem).includes(destino)) falha("CONFLITO");
}

export const checagemPublicacao = z.strictObject({ destino: z.boolean(), correspondencia: z.boolean(), elegibilidade: z.boolean(), afiliado: z.boolean() });
export type ChecagemPublicacao = z.input<typeof checagemPublicacao>;

const redirecionadoresGenericos = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "rebrand.ly", "buff.ly", "cutt.ly"]);
export function destinoPermitido(url: string, hosts: readonly string[] | undefined) {
  if (!urlHttps.safeParse(url).success || !Array.isArray(hosts)) return false;
  const parsed = new URL(url);
  return !parsed.port && !redirecionadoresGenericos.has(parsed.hostname) && hosts.some((host) => typeof host === "string" && host.toLowerCase() === parsed.hostname);
}

export function validarPublicacao(dados: { produtoPublicado: boolean; lojaAtiva: boolean; url: string; rotulo: string; hosts: string[]; checagem?: ChecagemPublicacao }) {
  if (!dados.produtoPublicado || !dados.lojaAtiva || !dados.rotulo.trim() || !destinoPermitido(dados.url, dados.hosts) ||
    !dados.checagem?.destino || !dados.checagem.correspondencia || !dados.checagem.elegibilidade || !dados.checagem.afiliado) falha("REGRA_INVALIDA");
}
