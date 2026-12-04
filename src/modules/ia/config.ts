import "server-only";
import { z } from "zod";
import { falha, urlHttps } from "../contratos";

const baseUrl = urlHttps.refine((value) => !/[?#]/.test(value))
  .transform((value) => new URL(value).href.replace(/\/+$/, ""))
  .refine((value) => !/\/chat\/completions$/i.test(value));

const importacaoConfig = z.object({
  IMPORTACAO_IA_ENABLED: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  IA_PROVEDOR: z.literal("openai-compativel").default("openai-compativel"),
  IA_BASE_URL: baseUrl.default("https://api.openai.com/v1"),
  IA_API_KEY: z.string().trim().refine((v) => /^[\x21-\x7e]+$/.test(v)).optional(),
  IA_MODELO: z.string().trim().min(1).max(200).optional(),
});

const decimal = (max: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const precosConfig = z.object({
  PRECOS_INTERVALO_MINUTOS: decimal(10080).default(720),
  PRECOS_CONCORRENCIA: decimal(16).default(2),
});

type Ambiente = Record<string, string | undefined>;

export function lerConfigImportacao(env: Ambiente = process.env) {
  const result = importacaoConfig.safeParse({ ...env, IA_API_KEY: env.IA_API_KEY === "" ? undefined : env.IA_API_KEY,
    IA_MODELO: env.IA_MODELO === "" ? undefined : env.IA_MODELO });
  if (!result.success) falha("INDISPONIVEL");
  const config = result.data;
  if (!config.IMPORTACAO_IA_ENABLED) return { habilitada: false } as const;
  if (!config.IA_API_KEY || !config.IA_MODELO) falha("INDISPONIVEL");
  return { habilitada: true, endpoint: `${config.IA_BASE_URL}/chat/completions`, chave: config.IA_API_KEY,
    modelo: config.IA_MODELO } as const;
}

export function lerConfigPrecos(env: Ambiente = process.env) {
  const result = precosConfig.safeParse(env);
  if (!result.success) falha("INDISPONIVEL");
  return { intervaloMinutos: result.data.PRECOS_INTERVALO_MINUTOS, concorrencia: result.data.PRECOS_CONCORRENCIA };
}
