import { z } from "zod";

const erros = {
  ENTRADA_INVALIDA: 400, LOGIN_NECESSARIO: 401, SEM_PERMISSAO: 403,
  NAO_ENCONTRADO: 404, CONFLITO: 409, REGRA_INVALIDA: 422, LIMITE_EXCEDIDO: 429, INDISPONIVEL: 503,
  RECONEXAO_NECESSARIA: 503, ERRO_INTERNO: 500,
} as const;

export class ErroContrato extends Error {
  readonly status;
  constructor(readonly code: keyof typeof erros, readonly fields?: Record<string, string[]>) {
    super(code);
    this.name = "ErroContrato";
    this.status = erros[code];
  }
  toJSON() { return { code: this.code, status: this.status, ...(this.fields && { fields: this.fields }) }; }
}

export function falha(code: ErroContrato["code"]): never { throw new ErroContrato(code); }

export function erroContrato(error: unknown): ErroContrato {
  if (error instanceof ErroContrato) return error;
  for (let cause = error, depth = 0; cause && typeof cause === "object" && depth < 5; depth++) {
    const e = cause as { code?: string; cause?: unknown; message?: string };
    if (["23505", "23503", "40001", "40P01"].includes(e.code ?? "")) return new ErroContrato("CONFLITO");
    if (/^(08|53)|^57P0[123]$|^E(?:CONN|TIMEDOUT|HOST|NET)/.test(e.code ?? "") ||
      /^(connection terminated|timeout exceeded when trying to connect|query read timeout)/i.test(e.message ?? "")) return new ErroContrato("INDISPONIVEL");
    cause = e.cause;
  }
  return new ErroContrato("ERRO_INTERNO");
}

export type ResultadoAction<T> = { ok: true; data: T } | { ok: false; error: ReturnType<ErroContrato["toJSON"]> };
export async function resultado<T>(fn: () => Promise<T>): Promise<ResultadoAction<T>> {
  try { return { ok: true, data: await fn() }; }
  catch (error) { return { ok: false, error: erroContrato(error).toJSON() }; }
}

export async function leitura<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (error) { throw erroContrato(error); }
}

export function validar<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string[]> = Object.create(null);
  for (const issue of result.error.issues) (fields[issue.path.join(".") || "_form"] ??= []).push(issue.message);
  throw new ErroContrato("ENTRADA_INVALIDA", Object.fromEntries(Object.entries(fields)));
}

export const uuid = z.uuid().transform((s) => s.toLowerCase());
export const slugValido = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const texto = (max = 2000) => z.string().trim().min(1).max(max).refine((s) => !/<\s*[!/?a-z]/i.test(s), "Use texto sem HTML.");
export const urlHttps = z.string().max(2048).refine((s) => {
  if (!/^https:\/\/[^/?#]/i.test(s) || /[\s\\\u0000-\u001f\u007f]/.test(s)) return false;
  try { const url = new URL(s); return url.protocol === "https:" && !url.username && !url.password && !s.split(/[/?#]/)[2]?.includes("@"); }
  catch { return false; }
}, "Informe uma URL HTTPS sem credenciais.");
export const inteiroPositivo = z.number().int().min(1).max(2147483647);
export const paginaValida = z.union([z.number(), z.string().regex(/^[0-9]+$/).transform(Number)])
  .pipe(inteiroPositivo).default(1);
export const periodoValido = z.union([z.literal(30), z.literal(90), z.literal("30").transform(() => 30 as const), z.literal("90").transform(() => 90 as const)]).default(30);
export const dataOffset = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
export const tamanhoPagina = 24;
export const offset = (pagina: number) => (pagina - 1) * tamanhoPagina;
export const iso = (date: Date | null) => date?.toISOString() ?? null;
export type Lista<T> = { itens: T[]; pagina: number; total: number };
