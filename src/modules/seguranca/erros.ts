import { ErroContrato, falha } from "../contratos";

// Converte qualquer falha de transporte/config em ErroContrato sem vazar
// mensagens internas (host, token, stack). Preserva erros de contrato ja tipados.
export function neutralizarErro(error: unknown, padrao: ErroContrato["code"] = "INDISPONIVEL"): ErroContrato {
  if (error instanceof ErroContrato) return error;
  try {
    falha(padrao);
  } catch (normalizado) {
    return normalizado as ErroContrato;
  }
}
