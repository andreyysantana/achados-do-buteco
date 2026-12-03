import { falha } from "../contratos";

export type Acesso = "P" | "M" | "A";
export type ConfirmacaoGuilda = { membro: boolean; cargos: readonly string[] };

export async function autorizar<T>(nivel: Acesso, sessao: T | null, consultar: (sessao: T) => Promise<ConfirmacaoGuilda>, moderadores: readonly string[]) {
  if (nivel === "P") return sessao;
  if (!sessao) falha("LOGIN_NECESSARIO");
  const confirmacao = await consultar(sessao);
  if (!confirmacao.membro || (nivel === "A" && !confirmacao.cargos.some((cargo) => moderadores.includes(cargo)))) falha("SEM_PERMISSAO");
  return sessao;
}

export function cacheGuilda(ttlMs: number, max = 2000) {
  const cache = new Map<string, { valor: ConfirmacaoGuilda; expira: number }>();
  const pendentes = new Map<string, Promise<ConfirmacaoGuilda>>();
  return async (chave: string, consultar: () => Promise<ConfirmacaoGuilda>, relogio = Date.now) => {
    const item = cache.get(chave);
    if (item && item.expira > relogio()) return item.valor;
    cache.delete(chave);
    const emAndamento = pendentes.get(chave);
    if (emAndamento) return emAndamento;
    const tarefa = Promise.resolve().then(consultar).then((valor) => {
      if (cache.size >= max) cache.delete(cache.keys().next().value!);
      cache.set(chave, { valor, expira: relogio() + ttlMs });
      return valor;
    }).finally(() => pendentes.delete(chave));
    pendentes.set(chave, tarefa);
    return tarefa;
  };
}
