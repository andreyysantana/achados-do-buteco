import { erroContrato, falha } from "@/modules/contratos";
import { exigirModerador } from "@/modules/identidade";
import { exigirOauthMl, lerConfigMl } from "@/modules/mercadolivre/config";
import { gerarUrlAutorizacao } from "@/modules/mercadolivre/oauth";
import { cabecalhosErroHttp, limitar } from "@/modules/seguranca/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    if (url.search) falha("ENTRADA_INVALIDA");
    const ator = await exigirModerador();
    limitar.mlOAuth(ator.id);
    const config = lerConfigMl();
    if (!config.habilitada) falha("INDISPONIVEL");
    exigirOauthMl(config);
    const autorizacao = gerarUrlAutorizacao(config);
    if (!autorizacao) falha("INDISPONIVEL");
    return new Response(null, { status: 302, headers: { "Cache-Control": "no-store", Location: autorizacao.url } });
  } catch (error) {
    const e = erroContrato(error);
    if (e.code === "SEM_PERMISSAO" || e.code === "LOGIN_NECESSARIO") {
      return Response.redirect(new URL("/entrar?retorno=/admin", request.url), 303);
    }
    return Response.json({ error: e.toJSON() }, { status: e.status, headers: cabecalhosErroHttp(error) });
  }
}
