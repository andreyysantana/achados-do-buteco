import type { FontePreco } from "./politica";

const hora = 3600000;
export const inicioJanela = (agora: Date, periodo: 30 | 90) => new Date(agora.getTime() - periodo * 24 * hora);
export type EstadoHistorico = "sem_dados" | "desatualizado" | "unico" | "serie";
export type ObservacaoComparavel = { id: string; observedAt: Date; amountCents: number; shippingCents: number | null; currency: string; conditions: string | null; sourceReference: string };

export function montarHistorico(input: { ofertaId: string; varianteId: string; periodo: 30 | 90 }, fonte: FontePreco | null, observacoes: readonly ObservacaoComparavel[], agora: Date) {
  const inicio = inicioJanela(agora, input.periodo);
  const recorte = fonte ? observacoes.filter((p) => p.currency === "BRL" && p.conditions === fonte.condicao && p.sourceReference === fonte.fonteRef && p.observedAt >= inicio && p.observedAt <= agora)
    .sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime() || a.id.localeCompare(b.id)) : [];
  const lacunas: { inicio: string; fim: string }[] = [];
  let menorCentavos: number | null = null;
  for (const [index, point] of recorte.entries()) {
    menorCentavos = Math.min(menorCentavos ?? point.amountCents, point.amountCents);
    const anterior = recorte[index - 1];
    if (anterior && fonte && point.observedAt.getTime() - anterior.observedAt.getTime() > fonte.frequenciaHoras * hora) {
      lacunas.push({ inicio: anterior.observedAt.toISOString(), fim: point.observedAt.toISOString() });
    }
  }
  const ultimo = recorte.at(-1);
  const estado: EstadoHistorico = !ultimo || !fonte ? "sem_dados" :
    agora.getTime() - ultimo.observedAt.getTime() > fonte.prazoHoras * hora ? "desatualizado" : recorte.length === 1 ? "unico" : "serie";
  return { ...input, moeda: "BRL" as const, condicao: fonte?.condicao ?? null, estado,
    pontos: recorte.map((p) => ({ observadoEm: p.observedAt.toISOString(), centavos: p.amountCents, freteCentavos: p.shippingCents })),
    menorCentavos, ultimaVerificacao: ultimo?.observedAt.toISOString() ?? null, lacunas };
}
