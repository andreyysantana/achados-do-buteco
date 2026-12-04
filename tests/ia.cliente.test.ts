import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sugerirEditorial } from "@/modules/ia/cliente";
import { lerConfigImportacao, lerConfigPrecos } from "@/modules/ia/config";

vi.mock("server-only", () => ({}));
const controle = vi.hoisted(() => ({ reservarIa: vi.fn(), concluirIa: vi.fn() }));
vi.mock("@/modules/ia/controle", () => controle);
const fetchMock = vi.fn();
const entrada = {
  fatos: { titulo: "Teclado", specs: { Largura: "30 cm" }, oferta: { disponibilidade: "in_stock", preco: { moeda: "BRL", centavos: 21990 } } },
  evidencias: [{ id: "e1", campo: "titulo", texto: "Teclado" }, { id: "e2", campo: "spec", chave: "Largura", texto: "30 cm" }],
} as const;
const dados = () => structuredClone({ fatos: entrada.fatos, evidencias: [...entrada.evidencias] });
const sugestao = (valor: string, ...evidencias: string[]) => ({ valor, evidencias });
const resposta = (texto: string) => Response.json({ choices: [{ finish_reason: "stop", message: { content: texto } }] });

beforeEach(() => {
  fetchMock.mockReset();
  controle.reservarIa.mockReset().mockResolvedValue({ generation: "teste", teste: false });
  controle.concluirIa.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("IMPORTACAO_IA_ENABLED", "true");
  vi.stubEnv("IA_PROVEDOR", "openai-compativel");
  vi.stubEnv("IA_BASE_URL", "https://ia.example/v1/");
  vi.stubEnv("IA_API_KEY", "valor-ficticio");
  vi.stubEnv("IA_MODELO", "modelo-de-teste");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("configuração independente de IA e preços", () => {
  it("usa defaults e exige credenciais apenas quando ativa", () => {
    expect(lerConfigImportacao({})).toEqual({ habilitada: false });
    expect(lerConfigPrecos({})).toEqual({ intervaloMinutos: 720, concorrencia: 2 });
    expect(() => lerConfigImportacao({ IMPORTACAO_IA_ENABLED: "true" })).toThrow("INDISPONIVEL");
    expect(() => lerConfigImportacao({ IMPORTACAO_IA_ENABLED: "1" })).toThrow("INDISPONIVEL");
  });

  it("rejeita base insegura e números fora do formato ou intervalo", () => {
    for (const IA_BASE_URL of ["http://ia.example/v1", "https://x@ia.example/v1", "https://ia.example/?", "https://ia.example/v1#"])
      expect(() => lerConfigImportacao({ IA_BASE_URL })).toThrow("INDISPONIVEL");
    expect(() => lerConfigPrecos({ PRECOS_INTERVALO_MINUTOS: "1e2" })).toThrow("INDISPONIVEL");
    expect(() => lerConfigPrecos({ PRECOS_CONCORRENCIA: "17" })).toThrow("INDISPONIVEL");
  });
});

describe("cliente de IA", () => {
  it("faz POST no prefixo fixo e descarta invenções, referências desconhecidas e referências de campo incorreto", async () => {
    fetchMock.mockResolvedValueOnce(resposta(JSON.stringify({ schemaVersion: 1,
      titulo: sugestao("Teclado mecânico", "e1"), resumoEditorial: sugestao("Invenção", "e99"),
      specs: { Largura: sugestao("30 cm", "e2"), Altura: sugestao("30 cm", "e2"), Cor: sugestao("Preta", "e1") },
      pros: [sugestao("Sem base", "e99")], tags: null,
    })));
    await expect(sugerirEditorial(dados())).resolves.toEqual({ schemaVersion: 1, specs: { Largura: sugestao("30 cm", "e2") }, pros: [], tags: null });
    const [url, opcoes] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ia.example/v1/chat/completions");
    expect(opcoes).toMatchObject({ method: "POST", redirect: "error", cache: "no-store", credentials: "omit" });
    expect(opcoes.signal).toBeInstanceOf(AbortSignal);
    const payload = JSON.parse(opcoes.body);
    expect(payload).not.toHaveProperty("tools");
    expect(payload.messages[1].content).toContain("DADOS NÃO CONFIÁVEIS");
    expect(payload.messages[1].content).not.toMatch(/BRL|21990|in_stock|valor-ficticio/);
  });

  it.each(["não é JSON", '{"schemaVersion":1,"publicar":true}', '{"schemaVersion":1,"titulo":{"valor":"<b>HTML</b>","evidencias":["e1"]}}',
    '{"schemaVersion":1,"titulo":{"valor":"https://fora.example","evidencias":["e1"]}}'])
    ("rejeita saída inválida: %s", async (conteudo) => {
      fetchMock.mockResolvedValueOnce(resposta(conteudo));
      await expect(sugerirEditorial(dados())).rejects.toMatchObject({ code: "IA_SAIDA_INVALIDA" });
    });

  it("permite sugestão vazia e evita chamar a IA sem evidência editorial", async () => {
    await expect(sugerirEditorial({ fatos: {}, evidencias: [] })).resolves.toEqual({ schemaVersion: 1 });
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(resposta('{"schemaVersion":1,"titulo":null}'));
    await expect(sugerirEditorial(dados())).resolves.toEqual({ schemaVersion: 1, titulo: null });
  });

  it("limita a resposta e sanitiza erros de transporte", async () => {
    fetchMock.mockResolvedValueOnce(new Response("x".repeat(64 * 1024 + 1)));
    await expect(sugerirEditorial(dados())).rejects.toThrow(/^INDISPONIVEL$/);
    fetchMock.mockRejectedValueOnce(new Error("mensagem interna do transporte"));
    await expect(sugerirEditorial(dados())).rejects.toThrow(/^INDISPONIVEL$/);
    expect(controle.concluirIa.mock.calls.every(([, sucesso]) => sucesso === false)).toBe(true);
  });

  it("não envia ao provedor se a reserva estiver indisponível", async () => {
    controle.reservarIa.mockRejectedValueOnce(new Error("INDISPONIVEL"));
    await expect(sugerirEditorial(dados())).rejects.toThrow(/^INDISPONIVEL$/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("aborta a chamada no prazo e contabiliza a falha no disjuntor", async () => {
    const controller = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(controller.signal);
    try {
      fetchMock.mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("detalhe privado")), { once: true });
        controller.abort();
      }));
      await expect(sugerirEditorial(dados())).rejects.toThrow(/^INDISPONIVEL$/);
      expect(timeout).toHaveBeenCalledWith(12000);
      expect(controle.concluirIa).toHaveBeenCalledWith({ generation: "teste", teste: false }, false);
    } finally { timeout.mockRestore(); }
  });
});
