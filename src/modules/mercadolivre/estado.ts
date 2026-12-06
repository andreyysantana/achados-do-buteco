import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { falha } from "../contratos";

// State OAuth assinado e curto, sem armazenamento: carrega nonce + emissao.
// A assinatura usa a ML_TOKEN_KEY (>= 32 chars) e nunca vai ao cliente em claro.
const VALIDADE_MS = 10 * 60 * 1000;

type Payload = { n: string; t: number };

const b64url = (buffer: Buffer) => buffer.toString("base64url");

function assinar(payload: string, chave: string) {
  return b64url(createHmac("sha256", chave).update(payload).digest());
}

function comparaSeguro(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export function criarEstado(chave: string, agora = Date.now()) {
  const payload: Payload = { n: randomBytes(16).toString("base64url"), t: agora };
  const corpo = b64url(Buffer.from(JSON.stringify(payload)));
  return `${corpo}.${assinar(corpo, chave)}`;
}

export function validarEstado(estado: unknown, chave: string, agora = Date.now()) {
  if (typeof estado !== "string" || estado.length > 512) falha("ENTRADA_INVALIDA");
  const [corpo, assinatura, extra] = estado.split(".");
  if (!corpo || !assinatura || extra !== undefined) falha("ENTRADA_INVALIDA");
  const esperada = assinar(corpo, chave);
  if (!comparaSeguro(assinatura, esperada)) falha("ENTRADA_INVALIDA");
  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8")) as Payload;
  } catch {
    falha("ENTRADA_INVALIDA");
  }
  if (!payload || typeof payload.n !== "string" || typeof payload.t !== "number" || !Number.isFinite(payload.t)) falha("ENTRADA_INVALIDA");
  if (agora - payload.t > VALIDADE_MS || payload.t - agora > 60_000) falha("ENTRADA_INVALIDA");
  return payload.n;
}
