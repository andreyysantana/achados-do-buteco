import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const tokens = vi.hoisted(() => ({ obterAccessToken: vi.fn(), renovarAgora: vi.fn() }));
vi.mock("@/modules/mercadolivre/tokens", () => tokens);

const fetchMock = vi.fn();
const config = {
  habilitada: true as const, oauthConfigurado: true, clientId: "id", clientSecret: "segredo", redirectUri: "https://app.example/api/mercadolivre/callback",
  siteId: "MLB", tokenKey: "chave-aes-de-teste-com-no-minimo-32-caracteres", cacheTtlSegundos: 3600,
};

const { buscarProduto, buscarProdutos, buscarUsuario } = await import("@/modules/mercadolivre/cliente-api");

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  tokens.obterAccessToken.mockResolvedValue("access-1");
  tokens.renovarAgora.mockResolvedValue("access-2");
});

const json = (corpo: unknown, status = 200) => Response.json(corpo, { status });

describe("cliente da API do Mercado Livre", () => {
  it("usa host fixo e Bearer e devolve /users/me", async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 123, nickname: "buteco" }));
    await expect(buscarUsuario(config)).resolves.toMatchObject({ id: 123, nickname: "buteco" });
    const [url, opcoes] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.mercadolibre.com/users/me");
    expect(opcoes.headers.authorization).toBe("Bearer access-1");
  });

  it("em 401 renova (refresh rotativo) e repete uma unica vez com o novo token", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(json({ id: "42" }));
    await expect(buscarUsuario(config)).resolves.toMatchObject({ id: "42" });
    expect(tokens.renovarAgora).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].headers.authorization).toBe("Bearer access-2");
  });

  it("401 apos renovar exige reconexao sem nova tentativa infinita", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(buscarUsuario(config)).rejects.toMatchObject({ code: "RECONEXAO_NECESSARIA" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("busca em /products/search com site_id e q", async () => {
    fetchMock.mockResolvedValueOnce(json({ results: [{ id: "MLB1234567", name: "Teclado" }] }));
    await expect(buscarProdutos(config, "teclado")).resolves.toEqual([{ id: "MLB1234567", name: "Teclado" }]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.mercadolibre.com/products/search?site_id=MLB&q=teclado");
  });

  it("busca /products/{id} e trata 404 como ausencia", async () => {
    fetchMock.mockResolvedValueOnce(json({ id: "MLB1234567", name: "Teclado" }));
    await expect(buscarProduto(config, "MLB1234567")).resolves.toMatchObject({ id: "MLB1234567" });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(buscarProduto(config, "MLB1234567")).resolves.toBeNull();
  });

  it("rejeita id de produto invalido antes de chamar a API", async () => {
    await expect(buscarProduto(config, "../../users/me")).rejects.toMatchObject({ code: "ENTRADA_INVALIDA" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
