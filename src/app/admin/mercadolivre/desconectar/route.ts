import { erroContrato, falha } from "@/modules/contratos";
import { exigirModerador, validarOrigemMutacao } from "@/modules/identidade";
import { lerConfigMl } from "@/modules/mercadolivre/config";
import { removerCredencial, statusConta } from "@/modules/mercadolivre/tokens";
import { cabecalhosErroHttp, limitar } from "@/modules/seguranca/rate-limit";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

export async function POST() {
  try {
    await validarOrigemMutacao();
    const ator = await exigirModerador();
    limitar.mlOAuth(ator.id);
    const config = lerConfigMl();
    if (!config.habilitada) falha("INDISPONIVEL");
    await removerCredencial();
    return Response.json({ ok: true, conta: await statusConta(config) }, { headers: noStore });
  } catch (error) {
    const e = erroContrato(error);
    return Response.json({ error: e.toJSON() }, { status: e.status, headers: cabecalhosErroHttp(error) });
  }
}
