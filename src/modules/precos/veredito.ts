import type { FontePreco } from "./politica";
import { inicioJanela, type ObservacaoComparavel } from "./serie";

export const semVeredito = { estado: "sem_base", precoAtualCentavos: null, menorAnteriorCentavos: null, observadoEm: null } as const;
export type Veredito = {
  estado: "sem_base" | "novo_minimo" | "no_minimo" | "acima_do_minimo";
  precoAtualCentavos: number | null;
  menorAnteriorCentavos: number | null;
  observadoEm: string | null;
};

type Ponto = ObservacaoComparavel & { availability: string };
export const horaMs = 3_600_000;
export const aVista = (condicao: string) => ["pix", "boleto", "dinheiro", "a-vista"].includes(condicao);

export function montarVeredito(lastCheckedAt: Date, fonte: FontePreco, pontos: readonly Ponto[], agora: Date, periodo: 30 | 90,
  fuso = process.env.APP_TIMEZONE || "America/Sao_Paulo"): Veredito {
  const inicio = inicioJanela(agora, periodo);
  if (lastCheckedAt < inicio || lastCheckedAt > agora || +agora - +lastCheckedAt > fonte.prazoHoras * horaMs ||
    !fonte.permiteArmazenar || !fonte.permiteExibir) return semVeredito;

  const elegiveis = pontos.filter((p) => p.availability === "in_stock" && p.currency === "BRL" && p.conditions === fonte.condicao &&
    p.sourceReference === fonte.fonteRef && p.observedAt >= inicio && p.observedAt <= lastCheckedAt);
  const atuais = new Set(elegiveis.filter((p) => +p.observedAt === +lastCheckedAt).map((p) => p.amountCents));
  if (atuais.size !== 1) return semVeredito;
  const precoAtualCentavos = [...atuais][0];
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" });
  const diaAtual = dia.format(lastCheckedAt);
  let temDiaAnterior = false;
  let minimo = Infinity;
  for (const p of elegiveis) if (p.observedAt < lastCheckedAt) {
    minimo = Math.min(minimo, p.amountCents);
    if (dia.format(p.observedAt) !== diaAtual) temDiaAnterior = true;
  }
  return { precoAtualCentavos, observadoEm: lastCheckedAt.toISOString(), menorAnteriorCentavos: temDiaAnterior ? minimo : null,
    estado: !temDiaAnterior ? "sem_base" : precoAtualCentavos < minimo ? "novo_minimo" : precoAtualCentavos === minimo ? "no_minimo" : "acima_do_minimo" };
}
