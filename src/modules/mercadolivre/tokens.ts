import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, type Transacao } from "../../db";
import { mlCredenciais } from "../../db/schema";
import { falha } from "../contratos";
import { lerCorpoLimitado } from "../seguranca/corpo-http";
import { neutralizarErro } from "../seguranca/erros";
import type { ConfigML } from "./config";
import { exigirOauthMl } from "./config";
import { singleFlight } from "./concorrencia";
import type { StatusContaML } from "./tipos";
import { CONTA_ML_VAZIA } from "./tipos";

const tokenUrl = "https://api.mercadolibre.com/oauth/token";
const skewMs = 60_000;
const timeoutMs = 12_000;
const maxResposta = 64 * 1024;
const chaveId = eq(mlCredenciais.id, 1);

type Executor = typeof db | Transacao;

function chaveAes(tokenKey: string) {
  // ML_TOKEN_KEY e >= 32 chars; derivamos 32 bytes deterministicos com SHA-256.
  return createHash("sha256").update(tokenKey, "utf8").digest();
}

export function cifrar(texto: string, tokenKey: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", chaveAes(tokenKey), iv);
  const dados = Buffer.concat([cipher.update(texto, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, dados].map((parte) => parte.toString("base64url")).join(".");
}

export function decifrar(pacote: string, tokenKey: string) {
  const [ivB64, tagB64, dadosB64, extra] = pacote.split(".");
  if (!ivB64 || !tagB64 || !dadosB64 || extra !== undefined) falha("INDISPONIVEL");
  try {
    const decipher = createDecipheriv("aes-256-gcm", chaveAes(tokenKey), Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(dadosB64, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    falha("INDISPONIVEL");
  }
}

const tokenResposta = z.object({
  access_token: z.string().min(1).max(4096),
  refresh_token: z.string().min(1).max(4096),
  expires_in: z.number().int().positive(),
  scope: z.string().max(200).optional(),
  user_id: z.union([z.number(), z.string()]).optional(),
  nickname: z.string().max(120).optional(),
});

export type TokenPacote = z.output<typeof tokenResposta>;

async function postForm(body: URLSearchParams) {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const resposta = await fetch(tokenUrl, {
      method: "POST", redirect: "error", cache: "no-store", credentials: "omit", signal,
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: body.toString(),
    });
    if (!resposta.ok) {
      void resposta.body?.cancel().catch(() => {});
      if (resposta.status === 400 || resposta.status === 401) falha("RECONEXAO_NECESSARIA");
      falha("INDISPONIVEL");
    }
    const corpo = await lerCorpoLimitado(resposta, maxResposta);
    signal.throwIfAborted();
    return corpo;
  } catch (error) {
    throw neutralizarErro(error, "INDISPONIVEL");
  }
}

export async function trocarCodigo(config: ConfigML, code: string): Promise<TokenPacote> {
  exigirOauthMl(config);
  const corpo = await postForm(new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: config.redirectUri,
  }));
  try {
    return tokenResposta.parse(JSON.parse(corpo));
  } catch {
    falha("INDISPONIVEL");
  }
}

async function fazerRefresh(config: ConfigML, refreshToken: string): Promise<TokenPacote> {
  exigirOauthMl(config);
  const corpo = await postForm(new URLSearchParams({
    grant_type: "refresh_token",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
  }));
  try {
    return tokenResposta.parse(JSON.parse(corpo));
  } catch {
    falha("INDISPONIVEL");
  }
}

export type NovaCredencial = {
  mlUserId: string;
  mlNickname?: string | null;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  refreshExpiresAt?: Date | null;
  scope?: string | null;
};

export async function salvarCredencial(config: ConfigML, credencial: NovaCredencial, executor: Executor = db) {
  exigirOauthMl(config);
  const agora = new Date();
  await executor.insert(mlCredenciais).values({
    id: 1,
    mlUserId: credencial.mlUserId,
    mlNickname: credencial.mlNickname ?? null,
    accessTokenEnc: cifrar(credencial.accessToken, config.tokenKey),
    refreshTokenEnc: cifrar(credencial.refreshToken, config.tokenKey),
    accessExpiresAt: credencial.accessExpiresAt,
    refreshExpiresAt: credencial.refreshExpiresAt ?? null,
    scope: credencial.scope ?? null,
    createdAt: agora,
    updatedAt: agora,
  }).onConflictDoUpdate({
    // Reconectar a mesma conta (ou outra) sobrescreve a linha unica atomicamente.
    target: mlCredenciais.id,
    set: {
      mlUserId: credencial.mlUserId,
      mlNickname: credencial.mlNickname ?? null,
      accessTokenEnc: cifrar(credencial.accessToken, config.tokenKey),
      refreshTokenEnc: cifrar(credencial.refreshToken, config.tokenKey),
      accessExpiresAt: credencial.accessExpiresAt,
      refreshExpiresAt: credencial.refreshExpiresAt ?? null,
      scope: credencial.scope ?? null,
      updatedAt: agora,
    },
  });
}

export type Credencial = {
  mlUserId: string;
  mlNickname: string | null;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date | null;
  scope: string | null;
  updatedAt: Date;
};

export async function lerCredencial(config: ConfigML, executor: Executor = db): Promise<Credencial | null> {
  exigirOauthMl(config);
  const [linha] = await executor.select().from(mlCredenciais).where(chaveId).limit(1);
  if (!linha) return null;
  return {
    mlUserId: linha.mlUserId,
    mlNickname: linha.mlNickname,
    accessToken: decifrar(linha.accessTokenEnc, config.tokenKey),
    refreshToken: decifrar(linha.refreshTokenEnc, config.tokenKey),
    accessExpiresAt: linha.accessExpiresAt,
    refreshExpiresAt: linha.refreshExpiresAt,
    scope: linha.scope,
    updatedAt: linha.updatedAt,
  };
}

export async function removerCredencial(executor: Executor = db) {
  await executor.delete(mlCredenciais).where(chaveId);
}

export async function statusConta(config: ConfigML): Promise<StatusContaML> {
  if (!config.habilitada || !config.oauthConfigurado) return { ...CONTA_ML_VAZIA };
  const credencial = await lerCredencial(config);
  if (!credencial) return { ...CONTA_ML_VAZIA };
  return {
    conectado: true,
    mlUserId: credencial.mlUserId,
    nickname: credencial.mlNickname,
    escopo: credencial.scope,
    accessExpiraEm: credencial.accessExpiresAt.toISOString(),
    refreshExpiraEm: credencial.refreshExpiresAt?.toISOString() ?? null,
    atualizadoEm: credencial.updatedAt.toISOString(),
    precisaReconectar: credencial.refreshExpiresAt ? credencial.refreshExpiresAt.getTime() <= Date.now() : false,
  };
}

// Refresh rotativo: cada chamada devolve um novo refresh_token. Persistimos a
// nova credencial na mesma transacao antes de liberar o access para uso. Se o
// provedor recusa o refresh, apagamos a linha e exigimos reconexao.
async function renovar(config: ConfigML) {
  const credencial = await lerCredencial(config);
  if (!credencial) falha("RECONEXAO_NECESSARIA");
  const tokens = await fazerRefresh(config, credencial.refreshToken);
  const accessExpiresAt = new Date(Date.now() + tokens.expires_in * 1000);
  const refreshExpiresAt = credencial.refreshExpiresAt ?? null;
  await db.transaction(async (tx) => {
    await salvarCredencial(config, {
      mlUserId: credencial.mlUserId,
      mlNickname: tokens.nickname ?? credencial.mlNickname,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      accessExpiresAt,
      refreshExpiresAt,
      scope: tokens.scope ?? credencial.scope,
    }, tx);
  });
  return { accessToken: tokens.access_token, accessExpiresAt };
}

// Usado pelo cliente em 401: ignora o cache de expiracao e forca um refresh
// rotativo, ainda com single-flight para nao disparar refreshes paralelos.
export async function renovarAgora(config: ConfigML): Promise<string> {
  return singleFlight("ml:refresh", async () => {
    try {
      return (await renovar(config)).accessToken;
    } catch (error) {
      if ((error as { code?: string }).code === "RECONEXAO_NECESSARIA") {
        await removerCredencial().catch(() => {});
      }
      throw error;
    }
  });
}

export async function obterAccessToken(config: ConfigML): Promise<string> {
  const credencial = await lerCredencial(config);
  if (!credencial) falha("RECONEXAO_NECESSARIA");
  if (credencial.accessExpiresAt.getTime() - skewMs > Date.now()) return credencial.accessToken;
  return singleFlight("ml:refresh", async () => {
    // Outra chamada pode ter renovado enquanto aguardavamos o lock.
    const atual = await lerCredencial(config);
    if (atual && atual.accessExpiresAt.getTime() - skewMs > Date.now()) return atual.accessToken;
    try {
      return (await renovar(config)).accessToken;
    } catch (error) {
      if (error instanceof Error && (error as { code?: string }).code === "RECONEXAO_NECESSARIA") {
        await removerCredencial().catch(() => {});
      }
      throw error;
    }
  });
}
