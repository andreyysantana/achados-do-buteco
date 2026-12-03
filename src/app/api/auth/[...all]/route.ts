import { z } from "zod";
import { auth, identidadeConfig } from "../../../../modules/identidade/auth";
import { erroContrato, falha, validar } from "../../../../modules/contratos";
import { validarRetornoLocal } from "../../../../modules/identidade";
import { cabecalhosErroHttp, chaveRequisicao, limitar } from "../../../../modules/seguranca/rate-limit";

export const dynamic = "force-dynamic";
const entrada = z.strictObject({ provider: z.literal("discord"), callbackURL: z.string().optional(), errorCallbackURL: z.string().optional(), disableRedirect: z.boolean().optional() });

async function handler(request: Request) {
  try {
    const path = new URL(request.url).pathname.replace(/\/$/, "");
    if (!["GET /api/auth/get-session", "GET /api/auth/callback/discord", "POST /api/auth/sign-in/social", "POST /api/auth/sign-out"].includes(`${request.method} ${path}`)) falha("NAO_ENCONTRADO");
    if (!auth || !identidadeConfig) falha("INDISPONIVEL");
    const { origem } = identidadeConfig;
    if (request.method === "POST") {
      if (request.headers.get("origin") !== origem) falha("SEM_PERMISSAO");
      const chave = chaveRequisicao(request.headers);
      if (path.endsWith("/sign-in/social")) limitar.entrar(chave);
      else limitar.sair(chave);
    }
    if (path.endsWith("/sign-in/social")) {
      let body: unknown;
      try { body = await request.clone().json(); } catch { falha("ENTRADA_INVALIDA"); }
      const args = validar(entrada, body);
      const local = (value: string | undefined) => validarRetornoLocal(value?.startsWith(`${origem}/`) ? value.slice(origem.length) : value);
      const destino = local(args.callbackURL);
      if (args.errorCallbackURL !== undefined) local(args.errorCallbackURL);
      const callbackURL = destino === "/entrar" || destino.startsWith("/entrar?") ? destino : `/entrar?${new URLSearchParams({ retorno: destino })}`;
      const headers = new Headers(request.headers);
      headers.delete("content-length");
      headers.set("content-type", "application/json");
      request = new Request(request.url, { method: "POST", headers, body: JSON.stringify({ ...args, callbackURL }) });
    }
    return await auth.handler(request);
  } catch (error) {
    const e = erroContrato(error);
    return Response.json({ error: e.toJSON() }, { status: e.status, headers: cabecalhosErroHttp(error) });
  }
}
export { handler as GET, handler as POST };
