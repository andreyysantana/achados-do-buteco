import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/db", () => ({ db: { transaction: (fn: (tx: unknown) => unknown) => fn({}) }, schema: {} }));
vi.mock("../src/modules/catalogo", () => ({ listarCardsPorCategorias: vi.fn() }));

const { listarCardsPorCategorias } = await import("../src/modules/catalogo");
const { montarMontagem } = await import("../src/modules/montagem");
const { SLOTS } = await import("../src/modules/montagem/slots");
const { lerSelecaoMontagem } = await import("../src/modules/montagem/selecao");
const { ofertasDisponiveis, urlSaidaOferta } = await import("../src/modules/montagem/ofertas");
const { estadoOfertaPublico } = await import("../src/modules/catalogo/publico");

type Card = Awaited<ReturnType<typeof listarCardsPorCategorias>>[number];
type EstadoOferta = Card["estadoOferta"];

function card(
  slug: string,
  id: string,
  preco: number | null,
  estadoOferta: EstadoOferta = preco === null ? "sem_ofertas" : "ativa",
): Card {
  return {
    id,
    titulo: `Produto ${id}`,
    slug: `produto-${id}`,
    recomendacao: "Recomendação de teste",
    imagemUrl: null,
    licencaImagem: null,
    categoria: { id: `cat-${slug}`, nome: slug, slug },
    publicadoEm: null,
    url: `/produtos/produto-${id}`,
    melhorOferta: preco === null ? null : {
      id: `oferta-${id}`,
      varianteId: null,
      varianteNome: null,
      loja: { id: "loja", nome: "Loja", identificador: "loja" },
      couponCode: null,
      availability: "in_stock",
      precoAtualCentavos: preco,
      observadoEm: null,
      condicao: null,
      veredito: { estado: "sem_dados" },
    },
    estadoOferta,
    selo: null,
  } as unknown as Card;
}

const cards = [
  card("cpu", "cpu-1", 100000),
  card("cpu", "cpu-2", 90000),
  card("placa-mae", "placa-mae-1", 80000),
  card("memoria", "memoria-1", 30000),
  card("placa-de-video", "gpu-1", 250000),
  card("ssd", "ssd-1", 40000),
  card("fonte", "fonte-1", 35000),
  card("gabinete", "gabinete-1", 20000),
  card("cooler", "cooler-1", 15000),
];

const mockListar = vi.mocked(listarCardsPorCategorias);

beforeEach(() => {
  mockListar.mockReset();
  mockListar.mockImplementation(async (slugs) => cards.filter((c) => slugs.includes(c.categoria.slug)));
});

describe("montarMontagem", () => {
  it("monta todos os slots com opções e calcula o total da seleção válida", async () => {
    const resultado = await montarMontagem({
      cpu: "cpu-1",
      "placa-mae": "placa-mae-1",
      memoria: "memoria-1",
      "placa-de-video": "gpu-1",
      ssd: "ssd-1",
      fonte: "fonte-1",
      gabinete: "gabinete-1",
      cooler: "cooler-1",
    });

    expect(resultado.slots).toHaveLength(SLOTS.length);
    expect(resultado.slots.map((s) => s.chave)).toEqual(SLOTS.map((s) => s.chave));
    expect(resultado.faltando).toEqual([]);
    expect(resultado.totalCentavos).toBe(570000);
    expect(resultado.selecionados.cpu).toMatchObject({ id: "cpu-1" });
    expect(resultado.slots.find((s) => s.chave === "cpu")).toMatchObject({
      categoria: { slug: "cpu" },
      escolhido: { id: "cpu-1" },
      opcoes: [{ id: "cpu-1" }, { id: "cpu-2" }],
    });
  });

  it("ignora ids inválidos e de outra categoria, marcando os slots como faltando", async () => {
    const resultado = await montarMontagem({
      cpu: "cpu-1",
      "placa-mae": "id-inexistente",
      memoria: "cpu-2",
    });

    expect(resultado.selecionados.cpu).toMatchObject({ id: "cpu-1" });
    expect(resultado.selecionados["placa-mae"]).toBeUndefined();
    expect(resultado.selecionados.memoria).toBeUndefined();
    expect(resultado.faltando).toEqual(
      SLOTS.filter((s) => s.obrigatorio && s.chave !== "cpu").map((s) => s.chave),
    );
    expect(resultado.faltando).not.toContain("cooler");
    expect(resultado.totalCentavos).toBe(100000);
  });

  it("não lista slots opcionais (cooler) como faltando", async () => {
    const obrigatorios = SLOTS.filter((s) => s.obrigatorio);
    const resultado = await montarMontagem(
      Object.fromEntries(obrigatorios.map((s) => [s.chave, cards.find((c) => c.categoria.slug === s.categoriaSlug)!.id])),
    );

    expect(resultado.faltando).toEqual([]);
    expect(resultado.selecionados.cooler).toBeUndefined();
  });

  it("omite slots sem categoria publicada e não soma ofertas sem preço", async () => {
    mockListar.mockResolvedValue([card("cpu", "cpu-1", null), card("ssd", "ssd-1", 40000)]);

    const resultado = await montarMontagem({ cpu: "cpu-1", ssd: "ssd-1" });

    const cpu = resultado.slots.find((s) => s.chave === "cpu")!;
    const fonte = resultado.slots.find((s) => s.chave === "fonte")!;
    expect(cpu.opcoes[0]).toMatchObject({ id: "cpu-1" });
    expect(fonte.categoria).toBeNull();
    expect(fonte.opcoes).toEqual([]);
    expect(resultado.totalCentavos).toBe(40000);
    expect(resultado.faltando).not.toContain("cpu");
    expect(resultado.faltando).toContain("placa-mae");
    expect(resultado.faltando).not.toContain("ssd");
    expect(resultado.faltando).not.toContain("cooler");
  });
});

describe("disponibilidade de oferta (Ver oferta / Abrir todas)", () => {
  it("só expõe urlSaida para oferta ativa com melhor oferta", () => {
    expect(urlSaidaOferta(card("cpu", "cpu-1", 100000, "ativa"))).toBe("/api/ofertas/oferta-cpu-1/saida");
    expect(urlSaidaOferta(card("cpu", "cpu-1", 100000, "sem_ofertas"))).toBeNull();
    expect(urlSaidaOferta(card("cpu", "cpu-1", null, "ativa"))).toBeNull();
    expect(urlSaidaOferta(null)).toBeNull();
  });

  it("exclui itens sem oferta ativa da lista de 'Abrir todas as ofertas'", () => {
    const selecionados = {
      cpu: card("cpu", "cpu-1", 100000, "ativa"),
      "placa-mae": card("placa-mae", "placa-mae-1", 80000, "sem_ofertas"),
      memoria: card("memoria", "memoria-1", 30000, "sem_ofertas"),
      ssd: card("ssd", "ssd-1", 40000, "sem_ofertas"),
    };

    const disponiveis = ofertasDisponiveis(selecionados);
    expect(disponiveis.map((c) => c.id)).toEqual(["cpu-1"]);
  });
});

describe("estadoOfertaPublico", () => {
  it("neutraliza estados editoriais internos: só 'ativa' ou 'sem_ofertas'", () => {
    expect(estadoOfertaPublico(["ativa"])).toBe("ativa");
    expect(estadoOfertaPublico(["ativa", "em_revisao"])).toBe("ativa");
    expect(estadoOfertaPublico(["em_revisao"])).toBe("sem_ofertas");
    expect(estadoOfertaPublico(["encerrada"])).toBe("sem_ofertas");
    expect(estadoOfertaPublico(["em_revisao", "encerrada"])).toBe("sem_ofertas");
    expect(estadoOfertaPublico([])).toBe("sem_ofertas");
  });
});

describe("lerSelecaoMontagem", () => {
  it("ignora ids inválidos e chave repetida (array), mantendo apenas UUIDs válidos por slot", () => {
    const cpuId = crypto.randomUUID();
    const ssdId = crypto.randomUUID();
    const selecao = lerSelecaoMontagem({
      cpu: cpuId.toUpperCase(),
      "placa-mae": "nao-e-uuid",
      memoria: [crypto.randomUUID(), crypto.randomUUID()],
      ssd: `  ${ssdId}  `,
      fonte: "",
      desconhecida: crypto.randomUUID(),
    });

    expect(selecao).toEqual({ cpu: cpuId, ssd: ssdId });
    expect(selecao).not.toHaveProperty("placa-mae");
    expect(selecao).not.toHaveProperty("memoria");
    expect(selecao).not.toHaveProperty("fonte");
  });

  it("devolve seleção vazia quando nenhum parâmetro é informado", () => {
    expect(lerSelecaoMontagem({})).toEqual({});
  });
});