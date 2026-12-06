import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const api = vi.hoisted(() => ({ buscarProduto: vi.fn() }));
const publico = vi.hoisted(() => ({ extrairPublico: vi.fn() }));
vi.mock("@/modules/mercadolivre/cliente-api", () => api);
vi.mock("@/modules/mercadolivre/extrair-publico", () => publico);

const config = {
  habilitada: true as const, oauthConfigurado: true, clientId: "id", clientSecret: "segredo", redirectUri: "https://app.example/api/mercadolivre/callback",
  siteId: "MLB", tokenKey: "chave-aes-de-teste-com-no-minimo-32-caracteres", cacheTtlSegundos: 3600,
};
const { consultarMercadoLivre } = await import("@/modules/mercadolivre/servico");

beforeEach(() => {
  vi.resetAllMocks();
});

const entrada = (over: Record<string, unknown> = {}) => ({ url: undefined, catalogId: undefined, q: undefined, manual: undefined, ...over });

describe("orquestracao Catalogo -> pagina publica -> manual", () => {
  it("prefere o Catalogo autenticado quando resolve", async () => {
    api.buscarProduto.mockResolvedValueOnce({
      id: "MLB1234567", name: "Teclado", permalink: "https://www.mercadolivre.com.br/teclado/p/MLB1234567",
      pictures: [{ secure_url: "https://http2.mlstatic.com/a.jpg" }],
      attributes: [{ id: "PRICE", name: "Preco", value_name: "249.90" }, { id: "CURRENCY_ID", name: "Moeda", value_name: "BRL" }],
    });
    const { dados, fonte } = await consultarMercadoLivre(entrada({ catalogId: "MLB1234567" }), config);
    expect(fonte).toBe("catalogo");
    expect(dados).toMatchObject({ title: "Teclado", price: 24990, catalogId: "MLB1234567" });
    expect(api.buscarProduto).toHaveBeenCalledWith(config, "MLB1234567");
  });

  it("cai para a pagina publica quando o Catalogo falha, sem erro fatal", async () => {
    api.buscarProduto.mockRejectedValueOnce(new Error("RECONEXAO_NECESSARIA"));
    publico.extrairPublico.mockResolvedValueOnce({
      productUrl: "https://www.mercadolivre.com.br/teclado/p/MLB1234567", title: "Teclado Publico", priceCents: 19990,
    });
    const { dados, fonte } = await consultarMercadoLivre(entrada({ catalogId: "MLB1234567", url: "https://mercadolivre.com/sec/2abcde" }), config);
    expect(fonte).toBe("publico");
    expect(dados).toMatchObject({ title: "Teclado Publico", price: 19990 });
  });

  it("manual preenche lacunas mesmo quando todas as fontes falham", async () => {
    api.buscarProduto.mockRejectedValueOnce(new Error("falhou"));
    publico.extrairPublico.mockResolvedValueOnce(null);
    const { dados, fonte } = await consultarMercadoLivre(entrada({
      catalogId: "MLB1234567", url: "https://www.mercadolivre.com.br/x/p/MLB1234567",
      manual: { title: "Manual", price: 5000, originalPrice: 10000, productUrl: "https://www.mercadolivre.com.br/x/p/MLB1234567" },
    }), config);
    expect(fonte).toBe("manual");
    expect(dados).toMatchObject({ title: "Manual", price: 5000, originalPrice: 10000, discountPercent: 50 });
  });

  it("devolve campos ausentes como null e exige BRL para o preco", async () => {
    api.buscarProduto.mockResolvedValueOnce({
      id: "MLB1234567", name: "Sem preco", permalink: "https://www.mercadolivre.com.br/x/p/MLB1234567",
      attributes: [{ id: "PRICE", value_name: "249.90" }, { id: "CURRENCY_ID", value_name: "USD" }],
    });
    const { dados } = await consultarMercadoLivre(entrada({ catalogId: "MLB1234567" }), config);
    expect(dados.price).toBeNull();
    expect(dados.discountPercent).toBeNull();
    expect(dados.image).toBeNull();
  });

  it("nunca gera link de afiliado: productUrl invalido vira null", async () => {
    publico.extrairPublico.mockResolvedValueOnce({ productUrl: "https://evil.example/p", title: "X" });
    const { dados } = await consultarMercadoLivre(entrada({ url: "https://mercadolivre.com/sec/2abcde" }), config);
    expect(dados.productUrl).toBeNull();
  });
});
