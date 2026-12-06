// Single-flight em processo: chamadas concorrentes para a mesma chave aguardam
// a mesma promessa em vez de dispararem refreshes paralelos.
const emAndamento = new Map<string, Promise<unknown>>();

export function singleFlight<T>(chave: string, executar: () => Promise<T>): Promise<T> {
  const atual = emAndamento.get(chave) as Promise<T> | undefined;
  if (atual) return atual;
  const tarefa = Promise.resolve().then(executar).finally(() => {
    if (emAndamento.get(chave) === tarefa) emAndamento.delete(chave);
  });
  emAndamento.set(chave, tarefa);
  return tarefa;
}

export function limparSingleFlight() {
  emAndamento.clear();
}
