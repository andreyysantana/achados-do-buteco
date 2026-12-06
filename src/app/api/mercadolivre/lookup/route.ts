import { erroContrato, falha, validar } from "@/modules/contratos";
import { exigirModerador, validarOrigemMutacao } from "@/modules/identidade";
import { lerConfigMl } from "@/modules/mercadolivre/config";
import { consultarMercadoLivre, entradaLookup } from "@/modules/mercadolivre/servico";
import { cabecalhosErroHttp, limitar } from "@/modules/seguranca/rate-limit";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    await validarOrigemMutacao();
    const ator = await exigirModerador();
    limitar.mlLookup(ator.id);
    // Em modo público, a config pode estar ligada sem OAuth. Sem ML_ENABLED,
    // recusamos cedo para não gastar a requisição.
    const config = lerConfigMl();
    if (!config.habilitada) falha("INDISPONIVEL");
    let corpo: unknown;
    try {
      corpo = await request.json();
    } catch {
      falha("ENTRADA_INVALIDA");
    }
    const entrada = validar(entradaLookup, corpo);
    // consultarMercadoLivre nunca propaga falha de fonte; devolve o que existir.
    const resultado = await consultarMercadoLivre(entrada, config);
    return Response.json({ dados: resultado.dados, fonte: resultado.fonte }, { headers: noStore });
  } catch (error) {
    const e = erroContrato(error);
    return Response.json({ error: e.toJSON() }, { status: e.status, headers: cabecalhosErroHttp(error) });
  }
}
