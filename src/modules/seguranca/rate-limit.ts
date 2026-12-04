import { isIP } from "node:net";
import { ErroContrato } from "../contratos";

class ErroLimite extends ErroContrato {
  constructor(readonly retryAfter: number) {
    super("LIMITE_EXCEDIDO");
  }
}

export function criarJanelaFixa(limite: number, janelaMs: number, maxChaves = 10000, relogio = () => performance.now()) {
  let janelaAtual = -1;
  const contagens = new Map<string, number>();
  return (chave: string) => {
    const agora = relogio();
    const janela = Math.floor(agora / janelaMs);
    if (janelaAtual !== janela) {
      janelaAtual = janela;
      contagens.clear();
    }
    const contagem = contagens.get(chave);
    if (contagem === undefined ? contagens.size >= maxChaves : contagem >= limite) {
      throw new ErroLimite(Math.max(1, Math.ceil(((janela + 1) * janelaMs - agora) / 1000)));
    }
    contagens.set(chave, (contagem ?? 0) + 1);
  };
}

// O proxy de entrada deve sobrescrever a cadeia ou anexar o IP real como último valor.
// Só habilitar se requisições não puderem alcançar o app por fora desse proxy.
export function chaveRequisicao(cabecalhos: Headers, confiarProxy = process.env.RATE_LIMIT_TRUST_PROXY === "true") {
  const encaminhado = confiarProxy ? cabecalhos.get("x-forwarded-for") : null;
  if (!encaminhado) return "compartilhada";
  const ip = encaminhado.slice(encaminhado.lastIndexOf(",") + 1).trim();
  if (ip.includes("%")) return "compartilhada"; // escopos IPv6 são locais à interface do proxy
  switch (isIP(ip)) {
    case 4: return ip;
    case 6: return new URL(`http://[${ip}]`).hostname;
    default: return "compartilhada";
  }
}

function criarLimites() {
  const minuto = 60000;
  return {
    entrar: criarJanelaFixa(10, minuto),
    sair: criarJanelaFixa(20, minuto),
    sugerir: criarJanelaFixa(5, minuto),
    importar: criarJanelaFixa(5, minuto),
    avisar: criarJanelaFixa(10, minuto),
    saidaOferta: criarJanelaFixa(60, minuto),
    busca: criarJanelaFixa(60, minuto),
    mutarAlerta: criarJanelaFixa(15, minuto),
    listarAlertas: criarJanelaFixa(60, minuto),
  };
}

// Uma janela por operação, compartilhada somente no processo. Em múltiplas instâncias,
// usar um store compartilhado com incremento/expiração atômicos (ou limitar no ingress).
const estado = globalThis as typeof globalThis & { limitesAchados?: ReturnType<typeof criarLimites> };
export const limitar = estado.limitesAchados = { ...criarLimites(), ...estado.limitesAchados };

export function cabecalhosErroHttp(error: unknown) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (error instanceof ErroLimite) headers.set("Retry-After", String(error.retryAfter));
  return headers;
}
