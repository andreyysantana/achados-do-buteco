import { and, eq } from "drizzle-orm";
import { unstable_noStore as noStore } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db, schema } from "../../db";
import { erroContrato, falha, urlHttps, validar } from "../contratos";
import { auth, identidadeConfig, snowflake } from "./auth";
import { autorizar, cacheGuilda, type Acesso } from "./permissoes";

export function validarRetornoLocal(retorno: unknown = "/") {
  return validar(z.string().max(2048).refine((p) => {
    if (!p.startsWith("/") || /^(\/\/|\/%2f|\/%5c)|[\\\s\u0000-\u001f\u007f]/i.test(p)) return false;
    const url = new URL(p, "https://local.invalid");
    return url.origin === "https://local.invalid" && !url.pathname.startsWith("//");
  }), retorno);
}

async function lerSessao() {
  noStore();
  if (!auth) return null;
  try {
    const sessao = await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
    return sessao ? { id: sessao.user.id, nome: sessao.user.name, imagem: sessao.user.image ?? null, sessaoId: sessao.session.id } : null;
  } catch { falha("INDISPONIVEL"); }
}

export type UsuarioAtual = { id: string; nome: string };
export type UsuarioPublico = UsuarioAtual & { imagem: string | null };
const projetar = ({ id, nome }: UsuarioAtual) => ({ id, nome });
export async function usuarioAtual(): Promise<UsuarioPublico | null> {
  const user = await lerSessao();
  return user ? { ...projetar(user), imagem: user.imagem } : null;
}

const consultarCache = cacheGuilda((identidadeConfig?.env.MEMBERSHIP_TTL_SECONDS ?? 300) * 1000);
const membroDiscord = z.object({ roles: z.array(snowflake), user: z.object({ id: snowflake }).optional() });

async function consultarConfirmacao(sessao: NonNullable<Awaited<ReturnType<typeof lerSessao>>>) {
  if (!auth || !identidadeConfig) falha("INDISPONIVEL");
  const instance = auth;
  const guilda = identidadeConfig.env.DISCORD_GUILD_ID;
  return consultarCache(JSON.stringify([sessao.id, guilda, sessao.sessaoId]), async () => {
    try {
      const contas = await db.select({ id: schema.account.id, discordId: schema.account.accountId }).from(schema.account)
        .where(and(eq(schema.account.userId, sessao.id), eq(schema.account.providerId, "discord"))).limit(2);
      const [conta] = contas;
      if (contas.length !== 1 || !snowflake.safeParse(conta.discordId).success) return { membro: false, cargos: [] };
      const token = await instance.api.getAccessToken({ body: { accountId: conta.id, userId: sessao.id } });
      if (!token.accessToken) falha("INDISPONIVEL");
      if (!token.scopes.includes("guilds.members.read")) return { membro: false, cargos: [] };
      const response = await fetch(`https://discord.com/api/v10/users/@me/guilds/${guilda}/member`, {
        headers: { Authorization: `Bearer ${token.accessToken}` }, cache: "no-store", signal: AbortSignal.timeout(4000), redirect: "error",
      });
      if (response.status === 404) {
        const body: unknown = await response.json();
        if (z.object({ code: z.union([z.literal(10007), z.literal(10004)]) }).safeParse(body).success) return { membro: false, cargos: [] };
      }
      if (!response.ok) falha("INDISPONIVEL");
      const membro = membroDiscord.parse(await response.json());
      if (membro.user && membro.user.id !== conta.discordId) falha("INDISPONIVEL");
      return { membro: true, cargos: membro.roles };
    } catch { falha("INDISPONIVEL"); }
  });
}

export async function exigirAcesso(nivel: Acesso): Promise<UsuarioAtual | null> {
  if (nivel === "P") return null;
  // A configuração pode ser fornecida só no runtime do standalone.
  noStore();
  if (!identidadeConfig) falha("INDISPONIVEL");
  const sessao = await lerSessao();
  const permitido = await autorizar(nivel, sessao, consultarConfirmacao, identidadeConfig.cargosModeracao);
  return permitido ? projetar(permitido) : null;
}

export async function exigirMembro() { return (await exigirAcesso("M"))!; }
export async function exigirModerador() { return (await exigirAcesso("A"))!; }

export async function validarOrigemMutacao() {
  if (!identidadeConfig) falha("INDISPONIVEL");
  if ((await headers()).get("origin") !== identidadeConfig.origem) falha("SEM_PERMISSAO");
}

export function erroOAuth(error: string | undefined) {
  if (!error) return null;
  if (error === "access_denied") return "SEM_PERMISSAO" as const;
  if (/state|invalid_callback|missing_code/i.test(error)) return "ENTRADA_INVALIDA" as const;
  return "INDISPONIVEL" as const;
}

export async function estadoEntrar(retorno?: string) {
  noStore();
  const destino = validarRetornoLocal(retorno);
  const convite = urlHttps.safeParse(process.env.DISCORD_INVITE_URL);
  const conviteUrl = convite.success ? convite.data : null;
  if (!identidadeConfig) return { estado: "nao_configurado" as const, retorno: destino, conviteUrl };
  let estado: "deslogado" | "membro" | "fora_da_guilda" | "indisponivel" = "deslogado";
  try {
    const sessao = await lerSessao();
    if (sessao) estado = (await consultarConfirmacao(sessao)).membro ? "membro" : "fora_da_guilda";
  } catch (error) { estado = erroContrato(error).status === 403 ? "fora_da_guilda" : "indisponivel"; }
  return { estado, retorno: destino, conviteUrl };
}
