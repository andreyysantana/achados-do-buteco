import "server-only";
import { z } from "zod";
import { falha } from "../contratos";

// Host fixo do Mercado Livre. Nunca trocado por entrada do usuario.
export const ML_API_HOST = "api.mercadolibre.com";
export const ML_OAUTH_HOST = "auth.mercadolivre.com.br";
export const ML_SITE_PADRAO = "MLB";

const decimal = (max: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));

const redirectUri = z.url().refine((value) => {
  try {
    const url = new URL(value);
    return !url.username && !url.password && !url.search && !url.hash &&
      (url.protocol === "https:" || (url.protocol === "http:" && /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)));
  } catch {
    return false;
  }
}, "ML_REDIRECT_URI deve ser uma URL HTTPS canonica.");

const mlEnv = z.object({
  ML_ENABLED: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  ML_CLIENT_ID: z.string().trim().min(1).max(200).optional(),
  ML_CLIENT_SECRET: z.string().trim().min(1).max(400).optional(),
  ML_REDIRECT_URI: redirectUri.optional(),
  ML_SITE_ID: z.string().trim().regex(/^[A-Z]{3}$/).default(ML_SITE_PADRAO),
  ML_TOKEN_KEY: z.string().min(32).max(200).optional(),
  ML_CACHE_TTL_S: decimal(86400).default(3600),
});

type Ambiente = Record<string, string | undefined>;

// ACamada 2 (pagina publica) funciona sem credenciais OAuth. So a Camada 1
// (Catalogo) exige clientId/secret/redirect/tokenKey. Por isso "habilitada"
// significa apenas "feature ligada" e "oauthConfigurado" indica que a Camada 1
// pode operar. Sem OAuth o servico continua preenchendo via pagina publica.
export type ConfigML = Readonly<{
  habilitada: true;
  oauthConfigurado: boolean;
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string | null;
  siteId: string;
  tokenKey: string | null;
  cacheTtlSegundos: number;
}>;

export type ConfigMLDesligada = Readonly<{ habilitada: false }>;

const vazios = (env: Ambiente) => Object.fromEntries(Object.entries(env).map(([k, v]) => [k, v === "" ? undefined : v]));

export function lerConfigMl(env: Ambiente = process.env): ConfigML | ConfigMLDesligada {
  const result = mlEnv.safeParse(vazios(env));
  if (!result.success) falha("INDISPONIVEL");
  const config = result.data;
  if (!config.ML_ENABLED) return { habilitada: false } as const;
  const oauthConfigurado = Boolean(config.ML_CLIENT_ID && config.ML_CLIENT_SECRET && config.ML_REDIRECT_URI && config.ML_TOKEN_KEY);
  return {
    habilitada: true,
    oauthConfigurado,
    clientId: config.ML_CLIENT_ID ?? null,
    clientSecret: config.ML_CLIENT_SECRET ?? null,
    redirectUri: config.ML_REDIRECT_URI ?? null,
    siteId: config.ML_SITE_ID,
    tokenKey: config.ML_TOKEN_KEY ?? null,
    cacheTtlSegundos: config.ML_CACHE_TTL_S,
  } as const;
}

export function mlHabilitada(env: Ambiente = process.env) {
  return lerConfigMl(env).habilitada;
}

// Configura a Camada 1: exige credenciais validas. Usada por OAuth/tokens.
export function exigirOauthMl(config: ConfigML | ConfigMLDesligada): asserts config is ConfigML & {
  oauthConfigurado: true;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  tokenKey: string;
} {
  if (!config.habilitada || !config.oauthConfigurado) falha("INDISPONIVEL");
}
