import { buscar } from "../../../modules/busca";
import { lerConsultaBusca } from "../../../modules/busca/contrato";
import { erroContrato } from "../../../modules/contratos";
import { cabecalhosErroHttp, chaveRequisicao, limitar } from "../../../modules/seguranca/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    limitar.busca(chaveRequisicao(request.headers));
    const input = lerConsultaBusca(new URL(request.url).searchParams);
    return Response.json(await buscar(input), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const e = erroContrato(error);
    return Response.json({ error: e.toJSON() }, { status: e.status, headers: cabecalhosErroHttp(error) });
  }
}
