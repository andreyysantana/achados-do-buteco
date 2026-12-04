import { expect, it } from "vitest";
import { montarVeredito, semVeredito } from "@/modules/precos/veredito";

const agora = new Date("2026-12-03T05:00:00Z");
const atual = new Date("2026-12-03T04:00:00Z");
const fonte = { fonteRef: "loja", referencia: "https://loja.example/termos", cobertura: "Bens", condicao: "pix",
  frequenciaHoras: 12, prazoHoras: 24, permiteArmazenar: true, permiteExibir: true };
const ponto = (data: string | Date, amountCents: number) => ({ id: String(data), observedAt: new Date(data), amountCents,
  availability: "in_stock", currency: "BRL", conditions: "pix", sourceReference: "loja", shippingCents: 999 });

it("exige observação em estoque coincidente com snapshot, fonte, condição, BRL e frescor", () => {
  const p = ponto(atual, 100);
  for (const invalido of [{ ...p, availability: "unknown" }, { ...p, currency: "USD" }, { ...p, conditions: "boleto" },
    { ...p, sourceReference: "outra" }, ponto("2026-12-03T03:59:59Z", 100)]) {
    expect(montarVeredito(atual, fonte, [invalido], agora, 30)).toEqual(semVeredito);
  }
  expect(montarVeredito(atual, { ...fonte, permiteExibir: false }, [p], agora, 30)).toEqual(semVeredito);
  expect(montarVeredito(atual, fonte, [p], new Date("2026-12-04T05:00:00Z"), 90)).toEqual(semVeredito);
});

it("usa dia civil no fuso e mínimo estritamente anterior dentro da janela", () => {
  const mesmoDia = ponto("2026-12-03T03:30:00Z", 100);
  const diaAnterior = ponto("2026-12-03T02:59:00Z", 120);
  const antigo = ponto("2026-10-20T04:00:00Z", 90);
  const montar = (preco: number, dias: 30 | 90, outros = [mesmoDia, diaAnterior, antigo]) =>
    montarVeredito(atual, fonte, [ponto(atual, preco), ...outros], agora, dias, "America/Sao_Paulo");
  expect(montar(100, 30, [mesmoDia])).toMatchObject({ estado: "sem_base", precoAtualCentavos: 100, menorAnteriorCentavos: null });
  expect(montar(99, 30)).toMatchObject({ estado: "novo_minimo", menorAnteriorCentavos: 100 });
  expect(montar(100, 30)).toMatchObject({ estado: "no_minimo", menorAnteriorCentavos: 100 });
  expect(montar(100, 90)).toMatchObject({ estado: "acima_do_minimo", menorAnteriorCentavos: 90 });
});
