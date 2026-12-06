import type { LookupFunction } from "node:net";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ v4: vi.fn(), v6: vi.fn(), fetch: vi.fn(), destroy: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("node:dns/promises", () => ({ Resolver: class { resolve4 = mocks.v4; resolve6 = mocks.v6; cancel() {} } }));
vi.mock("undici", () => ({
  fetch: mocks.fetch,
  Agent: class {
    destroy = mocks.destroy;
    constructor(readonly options: { connect: { lookup: LookupFunction } }) {}
  },
}));

const fixture = readFileSync(new URL("./fixtures/mercadolivre/produto.html", import.meta.url), "utf8");
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
const secUrl = "https://mercadolivre.com/sec/2abcde";
const produtoUrl = "https://www.mercadolivre.com.br/teclado/p/MLB1234567";

const { extrairPublico, limparCachePublico } = await import("@/modules/mercadolivre/extrair-publico");

beforeEach(() => {
  vi.resetAllMocks();
  limparCachePublico();
  mocks.v4.mockResolvedValue(["93.184.216.34"]);
  mocks.v6.mockRejectedValue(Object.assign(new Error(), { code: "ENODATA" }));
});

describe("extracao da pagina publica do Mercado Livre", () => {
  it("extrai titulo, preco BRL, descricao e imagens de JSON-LD/OG", async () => {
    mocks.fetch.mockResolvedValueOnce(html(fixture));
    await expect(extrairPublico(produtoUrl, { ttlSegundos: 60 })).resolves.toEqual({
      productUrl: produtoUrl,
      title: "Teclado Mecanico 65%",
      priceCents: 24990,
      availability: "in_stock",
      description: "Teclado compacto com switch linear.",
      image: "https://http2.mlstatic.com/teclado-frente.jpg",
      images: ["https://http2.mlstatic.com/teclado-frente.jpg", "https://http2.mlstatic.com/teclado-lado.jpg"],
    });
  });

  it("resolve o redirecionamento mercadolivre.com/sec/ ate a pagina do produto e valida o host final", async () => {
    mocks.fetch
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: produtoUrl } }))
      .mockResolvedValueOnce(html(fixture));
    const resultado = await extrairPublico(secUrl, { ttlSegundos: 60 });
    expect(resultado?.productUrl).toBe(produtoUrl);
    expect(resultado?.priceCents).toBe(24990);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it("nao segue redirecionamento para fora do dominio do Mercado Livre", async () => {
    mocks.fetch.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://evil.example/p" } }));
    await expect(extrairPublico(secUrl, { ttlSegundos: 60 })).resolves.toBeNull();
  });

  it("falha de rede nao e fatal: devolve null", async () => {
    mocks.fetch.mockRejectedValueOnce(new Error("boom privado"));
    await expect(extrairPublico(produtoUrl, { ttlSegundos: 60 })).resolves.toBeNull();
  });

  it("rejeita URL fora do dominio antes de qualquer fetch", async () => {
    await expect(extrairPublico("https://evil.example/p", { ttlSegundos: 60 })).resolves.toBeNull();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("cacheia o resultado ate o TTL e nao repete o fetch", async () => {
    mocks.fetch.mockResolvedValue(html(fixture));
    await extrairPublico(produtoUrl, { ttlSegundos: 60, agora: 1_000 });
    await extrairPublico(produtoUrl, { ttlSegundos: 60, agora: 30_000 });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    await extrairPublico(produtoUrl, { ttlSegundos: 60, agora: 62_000 });
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });
});
