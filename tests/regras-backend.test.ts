import { describe, expect, it, vi } from "vitest";
import { falha } from "../src/modules/contratos";
import { autorizar, cacheGuilda } from "../src/modules/identidade/permissoes";
import { destinoPermitido, validarPublicacao, validarTransicao, type EstadoOferta } from "../src/modules/ofertas/regras";
import { fonteComparavel, type FontePreco } from "../src/modules/precos/politica";
import { montarHistorico, type ObservacaoComparavel } from "../src/modules/precos/serie";

describe("ofertas", () => {
  it("aceita somente as cinco transições do contrato", () => {
    const estados: EstadoOferta[] = ["rascunho", "ativa", "em_revisao", "encerrada"];
    const permitidas = ["rascunho:ativa", "ativa:em_revisao", "ativa:encerrada", "em_revisao:ativa", "em_revisao:encerrada"];
    for (const origem of estados) for (const destino of estados) {
      const transicao = () => validarTransicao(origem, destino);
      if (permitidas.includes(`${origem}:${destino}`)) expect(transicao).not.toThrow();
      else expect(transicao).toThrow(expect.objectContaining({ status: 409 }));
    }
  });

  it("exige conferência e host HTTPS exato, bloqueando credenciais, portas e encurtadores genéricos", () => {
    const hosts = ["loja.example", "bit.ly"];
    for (const url of ["http://loja.example", "https://www.loja.example", "https://loja.example.outro.example",
      "https://user@loja.example", "https://bit.ly/oferta"]) expect(destinoPermitido(url, hosts)).toBe(false);
    const dados = { hosts, produtoPublicado: true, lojaAtiva: true, url: "https://loja.example:443/item?q=ref", rotulo: "Afiliado" };
    expect(() => validarPublicacao(dados)).toThrow(expect.objectContaining({ status: 422 }));
    const checagem = { destino: true, correspondencia: true, elegibilidade: true, afiliado: true };
    expect(() => validarPublicacao({ ...dados, checagem })).not.toThrow();
    expect(() => validarPublicacao({ ...dados, lojaAtiva: false, checagem })).toThrow(expect.objectContaining({ status: 422 }));
  });

  it("aceita a porta HTTPS canônica explícita e rejeita portas não padrão", () => {
    const hosts = ["loja.example"];
    expect(destinoPermitido("https://loja.example/item", hosts)).toBe(true);
    expect(destinoPermitido("https://loja.example:443/item", hosts)).toBe(true);
    expect(destinoPermitido("https://loja.example:444/item", hosts)).toBe(false);
    expect(destinoPermitido("https://loja.example:80/item", hosts)).toBe(false);
  });
});

describe("histórico comparável", () => {
  const agora = new Date("2026-11-30T12:00:00.000Z");
  const umDia = 86400000;
  const base = { periodo: 30 as const, ofertaId: "oferta", varianteId: "variante" };
  const fonte: FontePreco = { fonteRef: "manual", referencia: "https://loja.example/termos", cobertura: "Catálogo fictício",
    condicao: "pix-sem-cupom", permiteArmazenar: true, permiteExibir: true, frequenciaHoras: 48, prazoHoras: 48 };
  const ponto = (dias: number, cents = 100, override: Partial<ObservacaoComparavel> = {}): ObservacaoComparavel => ({
    id: String(dias), observedAt: new Date(agora.getTime() - dias * umDia), amountCents: cents, shippingCents: 15,
    conditions: fonte.condicao, currency: "BRL", sourceReference: fonte.fonteRef, ...override,
  });

  it("não mistura moeda, fonte ou condição e ignora pontos fora da janela", () => {
    const historico = montarHistorico(base, fonte, [ponto(31), ponto(-1), ponto(1, 1, { currency: "USD" }),
      ponto(1, 1, { conditions: "assinatura" }), ponto(1, 1, { sourceReference: "outra" })], agora);
    expect(historico).toMatchObject({ estado: "sem_dados", pontos: [], menorCentavos: null, ultimaVerificacao: null });
    expect(fonteComparavel({ fonteReferencia: "manual", fontes: [{ ...fonte, permiteExibir: false }] })).toBeNull();
  });

  it("distingue único, desatualizado e série pela idade do último ponto", () => {
    expect(montarHistorico(base, fonte, [ponto(2)], agora).estado).toBe("unico");
    expect(montarHistorico(base, fonte, [ponto(3, 80)], agora)).toMatchObject({ estado: "desatualizado", menorCentavos: 80 });
    const serie = montarHistorico(base, fonte, [ponto(1, 105), ponto(30, 95), ponto(29, 99)], agora);
    expect(serie).toMatchObject({ estado: "serie", menorCentavos: 95, ultimaVerificacao: ponto(1).observedAt.toISOString(),
      lacunas: [{ inicio: ponto(29).observedAt.toISOString(), fim: ponto(1).observedAt.toISOString() }] });
    expect(serie.pontos.map((p) => [p.centavos, p.freteCentavos])).toEqual([[95, 15], [99, 15], [105, 15]]);
  });
});

describe("P/M/A e TTL", () => {
  it("separa público, sessão, membro e moderador", async () => {
    const consultar = vi.fn(async () => ({ membro: true, cargos: ["cargo-verificado"] }));
    const sessao = { id: "local" };
    await expect(autorizar("P", null, consultar, [])).resolves.toBeNull();
    await expect(autorizar("M", null, consultar, [])).rejects.toMatchObject({ status: 401 });
    expect(consultar).not.toHaveBeenCalled();
    await expect(autorizar("M", sessao, async () => ({ membro: false, cargos: ["cargo-verificado"] }), [])).rejects.toMatchObject({ status: 403 });
    await expect(autorizar("M", sessao, consultar, [])).resolves.toEqual(sessao);
    await expect(autorizar("A", sessao, consultar, ["outro"])).rejects.toMatchObject({ status: 403 });
    await expect(autorizar("A", sessao, consultar, ["cargo-verificado"])).resolves.toEqual(sessao);
  });

  it("não prolonga uma confirmação diante de falha do Discord", async () => {
    const cache = cacheGuilda(300);
    let agora = 1000;
    const relogio = () => agora;
    const provider = vi.fn().mockResolvedValueOnce({ membro: true, cargos: ["mod"] }).mockImplementationOnce(async () => falha("INDISPONIVEL"))
      .mockResolvedValueOnce({ membro: true, cargos: [] });
    const consultar = () => cache("sessao:guilda", provider, relogio);
    await expect(autorizar("A", "local", consultar, ["mod"])).resolves.toBe("local");
    agora = 1299;
    await expect(autorizar("A", "local", consultar, ["mod"])).resolves.toBe("local");
    agora = 1300;
    await expect(autorizar("A", "local", consultar, ["mod"])).rejects.toMatchObject({ status: 503 });
    await expect(autorizar("A", "local", consultar, ["mod"])).rejects.toMatchObject({ status: 403 });
    expect(provider).toHaveBeenCalledTimes(3);
  });
});
