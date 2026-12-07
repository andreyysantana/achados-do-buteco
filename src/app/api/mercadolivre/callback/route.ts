import { ErroContrato, erroContrato, falha } from "@/modules/contratos";
import { exigirOauthMl, lerConfigMl } from "@/modules/mercadolivre/config";
import { usuarioComToken } from "@/modules/mercadolivre/cliente-api";
import { validarEstado } from "@/modules/mercadolivre/estado";
import { salvarCredencial, trocarCodigo } from "@/modules/mercadolivre/tokens";
import { chaveRequisicao, limitar } from "@/modules/seguranca/rate-limit";

export const dynamic = "force-dynamic";

const destinoAdmin = (params: Record<string, string>) =>
  `/admin?${new URLSearchParams(params).toString()}`;

// 303 com Location relativo: o navegador resolve contra o host/porta público da
// requisição, sem vazar a origem interna do container (0.0.0.0/HOSTNAME).
const redirect = (location: string) =>
  new Response(null, { status: 303, headers: { "Cache-Control": "no-store", Location: location } });

export async function GET(request: Request) {
  try {
    limitar.mlOAuth(chaveRequisicao(request.headers));
    const config = lerConfigMl();
    if (!config.habilitada) falha("INDISPONIVEL");
    exigirOauthMl(config);
    const url = new URL(request.url);
    const erroMl = url.searchParams.get("error");
    if (erroMl) {
      const motivo = erroMl === "access_denied" ? "acesso_negado" : "oauth_erro";
      return redirect(destinoAdmin({ ml: motivo }));
    }
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || code.length > 2048) falha("ENTRADA_INVALIDA");
    validarEstado(state, config.tokenKey);

    const tokens = await trocarCodigo(config, code);
    const conta = await usuarioComToken(tokens.access_token);
    const accessExpiresAt = new Date(Date.now() + tokens.expires_in * 1000);
    await salvarCredencial(config, {
      mlUserId: String(conta.id),
      mlNickname: conta.nickname ?? tokens.nickname ?? null,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      accessExpiresAt,
      refreshExpiresAt: null,
      scope: tokens.scope ?? "read offline_access",
    });
    return redirect(destinoAdmin({ ml: "conectado" }));
  } catch (error) {
    const e = erroContrato(error);
    // Nunca vaza detalhes do provedor; apenas o codigo de contrato no redirect.
    return redirect(destinoAdmin({ ml: `erro_${e.code.toLowerCase()}` }));
  }
}

export function POST() {
  const error = new ErroContrato("NAO_ENCONTRADO").toJSON();
  return Response.json({ error }, { status: 404, headers: { "Cache-Control": "no-store" } });
}
