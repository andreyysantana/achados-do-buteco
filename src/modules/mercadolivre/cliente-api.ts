import "server-only";
import { z } from "zod";
import { falha } from "../contratos";
import { lerCorpoLimitado } from "../seguranca/corpo-http";
import { neutralizarErro } from "../seguranca/erros";
import { ML_API_HOST, type ConfigML } from "./config";
import { obterAccessToken, renovarAgora } from "./tokens";

const timeoutMs = 10_000;
const maxResposta = 256 * 1024;

// Host fixo: a URL final e sempre https://api.mercadolibre.com + caminho validado.
function urlApi(caminho: string) {
  const url = new URL(caminho, `https://${ML_API_HOST}`);
  if (url.hostname !== ML_API_HOST || url.protocol !== "https:" || url.pathname.includes("..")) falha("ENTRADA_INVALIDA");
  return url.href;
}

async function requisicao(caminho: string, token: string) {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const resposta = await fetch(urlApi(caminho), {
      method: "GET", redirect: "error", cache: "no-store", credentials: "omit", signal,
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (resposta.status === 401) {
      void resposta.body?.cancel().catch(() => {});
      return { status: 401 as const };
    }
    if (resposta.status === 404) {
      void resposta.body?.cancel().catch(() => {});
      return { status: 404 as const };
    }
    if (!resposta.ok) {
      void resposta.body?.cancel().catch(() => {});
      falha("INDISPONIVEL");
    }
    const corpo = await lerCorpoLimitado(resposta, maxResposta);
    signal.throwIfAborted();
    return { status: 200 as const, corpo };
  } catch (error) {
    throw neutralizarErro(error, "INDISPONIVEL");
  }
}

// 401 => refresh rotativo e uma unica nova tentativa com o novo access.
async function buscarJson(config: ConfigML, caminho: string): Promise<string | null> {
  const token = await obterAccessToken(config);
  const primeira = await requisicao(caminho, token);
  if (primeira.status === 404) return null;
  if (primeira.status === 200) return primeira.corpo;
  const renovado = await renovarAgora(config);
  const segunda = await requisicao(caminho, renovado);
  if (segunda.status === 404) return null;
  if (segunda.status === 401) falha("RECONEXAO_NECESSARIA");
  return segunda.corpo;
}

// Leitura pontual com token explicito (usada no callback, antes de persistir).
async function buscarJsonComToken(caminho: string, token: string): Promise<string | null> {
  const resposta = await requisicao(caminho, token);
  if (resposta.status === 404) return null;
  if (resposta.status === 401) falha("RECONEXAO_NECESSARIA");
  return resposta.corpo;
}

export async function usuarioComToken(caminhoToken: string) {
  const corpo = await buscarJsonComToken("/users/me", caminhoToken);
  if (corpo === null) falha("INDISPONIVEL");
  try {
    return usuario.parse(JSON.parse(corpo));
  } catch {
    falha("INDISPONIVEL");
  }
}

const usuario = z.object({
  id: z.union([z.number(), z.string()]),
  nickname: z.string().max(120).optional(),
}).passthrough();

const produto = z.object({
  id: z.string().min(1).max(80),
  name: z.string().max(300).optional(),
  permalink: z.string().max(2048).optional(),
  pictures: z.array(z.object({ secure_url: z.string().max(2048).optional(), url: z.string().max(2048).optional() })).max(50).optional(),
  descriptions: z.array(z.string().max(4000)).max(50).optional(),
  attributes: z.array(z.object({ id: z.string().optional(), name: z.string().optional(), value_name: z.string().optional() })).max(200).optional(),
}).passthrough();

export type ProdutoApiML = z.output<typeof produto>;

export async function buscarUsuario(config: ConfigML) {
  const corpo = await buscarJson(config, "/users/me");
  if (corpo === null) falha("INDISPONIVEL");
  try {
    return usuario.parse(JSON.parse(corpo));
  } catch {
    falha("INDISPONIVEL");
  }
}

export async function buscarProduto(config: ConfigML, id: string): Promise<ProdutoApiML | null> {
  if (!/^[A-Za-z]{3}\d{6,20}$/.test(id)) falha("ENTRADA_INVALIDA");
  const corpo = await buscarJson(config, `/products/${encodeURIComponent(id)}`);
  if (corpo === null) return null;
  try {
    return produto.parse(JSON.parse(corpo));
  } catch {
    falha("INDISPONIVEL");
  }
}

export async function buscarProdutos(config: ConfigML, q: string): Promise<ProdutoApiML[]> {
  if (!q.trim() || q.length > 200) falha("ENTRADA_INVALIDA");
  const params = new URLSearchParams({ site_id: config.siteId, q: q.trim() });
  const corpo = await buscarJson(config, `/products/search?${params.toString()}`);
  if (corpo === null) return [];
  try {
    const parsed = z.object({ results: z.array(produto).max(50).default([]) }).parse(JSON.parse(corpo));
    return parsed.results;
  } catch {
    falha("INDISPONIVEL");
  }
}
