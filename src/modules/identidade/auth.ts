import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { z } from "zod";
import { db, schema } from "../../db";
import { urlHttps } from "../contratos";

export const snowflake = z.string().regex(/^[1-9][0-9]{16,19}$/);
const listaCargos = z.string().default("")
  .transform((s) => (s.trim() ? s.split(",").map((id) => id.trim()).filter(Boolean) : []))
  .pipe(z.array(snowflake));
const envSchema = z.object({
  BETTER_AUTH_URL: z.url(), BETTER_AUTH_SECRET: z.string().min(32),
  DISCORD_CLIENT_ID: snowflake, DISCORD_CLIENT_SECRET: z.string().min(1), DISCORD_GUILD_ID: snowflake,
  DISCORD_MANAGER_ROLE_IDS: listaCargos,
  DISCORD_ADMIN_ROLE_IDS: listaCargos,
  DISCORD_MOD_ROLE_IDS: listaCargos,
  DISCORD_INVITE_URL: urlHttps.optional(),
  MEMBERSHIP_TTL_SECONDS: z.string().regex(/^[0-9]+$/).default("300").transform(Number).pipe(z.number().int().positive().max(2147483647)),
});

type AmbienteIdentidade = Record<string, string | undefined>;

function hostLocal(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

/* Gerente, Admin e o legado MOD concedem o mesmo acesso; a união evita duplicatas. */
export function unirCargosModeracao(env: {
  DISCORD_MANAGER_ROLE_IDS: readonly string[];
  DISCORD_ADMIN_ROLE_IDS: readonly string[];
  DISCORD_MOD_ROLE_IDS: readonly string[];
}) {
  return Array.from(new Set([
    ...env.DISCORD_MANAGER_ROLE_IDS,
    ...env.DISCORD_ADMIN_ROLE_IDS,
    ...env.DISCORD_MOD_ROLE_IDS,
  ]));
}

export function configuracaoIdentidade(entrada: AmbienteIdentidade = process.env) {
  const parsed = envSchema.safeParse(entrada);
  if (!parsed.success) {
    if (entrada.DISCORD_CLIENT_ID || entrada.DISCORD_CLIENT_SECRET) {
      console.warn("Identidade Discord desabilitada; verifique:", parsed.error.issues.map((issue) => issue.path.join(".")).join(", "));
    }
    return null;
  }
  const env = parsed.data;
  const url = new URL(env.BETTER_AUTH_URL);
  const local = hostLocal(url.hostname);
  // Regras estritas de produção (HTTPS e segredo próprio) não se aplicam a loopback local.
  const modoEstrito = entrada.NODE_ENV === "production" && !local;
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
    (url.protocol !== "https:" && (modoEstrito || url.protocol !== "http:"))) {
    console.warn("Identidade Discord desabilitada; BETTER_AUTH_URL deve ser a origem canônica.");
    return null;
  }
  if (modoEstrito && /^(troque-este-segredo|desenvolvimento-local)/i.test(env.BETTER_AUTH_SECRET)) {
    console.warn("Identidade Discord desabilitada; configure um BETTER_AUTH_SECRET próprio.");
    return null;
  }
  return { origem: url.origin, cookiesSeguros: url.protocol === "https:", env, cargosModeracao: unirCargosModeracao(env) };
}

export const identidadeConfig = configuracaoIdentidade();

export const auth = identidadeConfig && betterAuth({
  baseURL: identidadeConfig.origem,
  secret: identidadeConfig.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  socialProviders: {
    discord: { clientId: identidadeConfig.env.DISCORD_CLIENT_ID, clientSecret: identidadeConfig.env.DISCORD_CLIENT_SECRET,
      scope: ["guilds.members.read"], prompt: "consent" },
  },
  advanced: {
    useSecureCookies: identidadeConfig.cookiesSeguros,
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: identidadeConfig.cookiesSeguros },
  },
  account: { encryptOAuthTokens: true, storeAccountCookie: false, accountLinking: { enabled: false } },
  session: { cookieCache: { enabled: false } },
  onAPIError: { errorURL: `${identidadeConfig.origem}/entrar`, onError: () => { /* não registrar payloads OAuth */ } },
  logger: { disabled: true },
});
