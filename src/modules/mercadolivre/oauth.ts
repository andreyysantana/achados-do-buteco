import "server-only";
import { exigirOauthMl, ML_OAUTH_HOST, type ConfigML } from "./config";
import { criarEstado } from "./estado";

const escopos = ["read", "offline_access"] as const;

// Monta a URL de consentimento com escopo minimo (read + refresh offline).
export function urlAutorizacao(config: ConfigML, estado: string) {
  if (!estado) return null;
  exigirOauthMl(config);
  const url = new URL(`https://${ML_OAUTH_HOST}/authorization`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", estado);
  url.searchParams.set("scope", escopos.join(" "));
  return url.href;
}

export function gerarUrlAutorizacao(config: ConfigML) {
  exigirOauthMl(config);
  const estado = criarEstado(config.tokenKey);
  const url = urlAutorizacao(config, estado);
  return url ? { url, estado } : null;
}
