import { uuid } from "../contratos";
import { SLOTS, type SelecaoMontagem } from "./slots";

type ParamsBrutos = Record<string, string | string[] | undefined>;

export function lerSelecaoMontagem(bruto: ParamsBrutos): SelecaoMontagem {
  const selecao: SelecaoMontagem = {};
  for (const slot of SLOTS) {
    const valor = bruto[slot.chave];
    // Chave repetida (array) é ambígua: ignora por completo.
    if (Array.isArray(valor)) continue;
    const id = uuid.safeParse((valor ?? "").trim());
    if (id.success) selecao[slot.chave] = id.data;
  }
  return selecao;
}
