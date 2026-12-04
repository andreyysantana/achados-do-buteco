import type { LookupFunction } from "node:net";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { coletarHtml } from "@/modules/importacao/coleta";
import { normalizarUrlColeta } from "@/modules/importacao/url";

const mocks = vi.hoisted(() => ({ v4: vi.fn(), v6: vi.fn(), fetch: vi.fn(), destroy: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("node:dns/promises", () => ({ Resolver: class { resolve4 = mocks.v4; resolve6 = mocks.v6; cancel() {} } }));
vi.mock("undici", () => ({ fetch: mocks.fetch, Agent: class {
  destroy = mocks.destroy;
  constructor(readonly options: { connect: { lookup: LookupFunction } }) {}
} }));

const url = "https://loja.example/produto";
const politica = { isActive: true, allowedHosts: ["loja.example", "afiliado.example"],
  perfil: { hosts: ["loja.example"], removerTracking: ["utm_source"] } };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.v4.mockResolvedValue(["93.184.216.34"]);
  mocks.v6.mockRejectedValue(Object.assign(new Error(), { code: "ENODATA" }));
});

describe("política da coleta", () => {
  it("normaliza sem reescrever parâmetros de variante, vendedor e anúncio", () => {
    expect(normalizarUrlColeta("HTTPS://LOJA.EXAMPLE/produto?variante=A%20B&utm_source=demo&vendedor=2&id=7#secao", politica))
      .toBe(`${url}?variante=A%20B&vendedor=2&id=7`);
  });

  it.each(["https://fora.example/p", "https://afiliado.example/p", "https://sub.loja.example/p", "https://loja.example:443/p",
    "https://user@loja.example/p", "https://loja.example/p?access_token=redigido", "https://127.0.0.1/p", "https://loja.example./p"])
    ("nega %s antes do DNS", async (entrada) => {
      await expect(coletarHtml(entrada, politica)).rejects.toMatchObject({ code: "REGRA_INVALIDA" });
      expect(mocks.v4).not.toHaveBeenCalled();
    });

  it("nega loja inativa, perfil ausente e encurtador mesmo nas duas listas", () => {
    expect(() => normalizarUrlColeta(url, { ...politica, isActive: false })).toThrow("REGRA_INVALIDA");
    expect(() => normalizarUrlColeta(url, { ...politica, perfil: undefined })).toThrow("REGRA_INVALIDA");
    expect(() => normalizarUrlColeta("https://bit.ly/p", { isActive: true, allowedHosts: ["bit.ly"], perfil: { hosts: ["bit.ly"] } }))
      .toThrow("REGRA_INVALIDA");
  });

  it.each(["10.0.0.5", "100.64.0.1", "169.254.169.254", "168.63.129.16", "192.0.2.1", "::1", "::ffff:93.184.216.34", "fe80::1", "fd00::1"])
    ("rejeita toda a resolução se incluir %s ao lado de IP público", async (ip) => {
      const v6 = ip.includes(":");
      if (v6) mocks.v6.mockResolvedValue([ip]); else mocks.v4.mockResolvedValue(["93.184.216.34", ip]);
      await expect(coletarHtml(url, politica)).rejects.toMatchObject({ code: "REGRA_INVALIDA" });
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

  it("fixa IP no lookup de conexão e refaz DNS a cada salto", async () => {
    mocks.v4.mockResolvedValueOnce(["93.184.216.34"]).mockResolvedValueOnce(["10.0.0.5"]);
    mocks.fetch.mockImplementationOnce((destino, opcoes) => {
      expect(destino).toBe(url); // O hostname permanece na requisição para Host/SNI/TLS.
      expect(opcoes).toMatchObject({ redirect: "manual", credentials: "omit" });
      const lookup: LookupFunction = opcoes.dispatcher.options.connect.lookup;
      const cb = vi.fn();
      lookup("loja.example", { all: true }, cb);
      expect(cb).toHaveBeenCalledWith(null, [{ address: "93.184.216.34", family: 4 }]);
      expect(mocks.v4).toHaveBeenCalledTimes(1);
      lookup("outro.example", {}, cb);
      expect(cb.mock.lastCall?.[0]).toBeInstanceOf(Error);
      return new Response(null, { status: 302, headers: { location: "/outro" } });
    });
    await expect(coletarHtml(url, politica)).rejects.toMatchObject({ code: "REGRA_INVALIDA" });
    expect(mocks.v4).toHaveBeenCalledTimes(2);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
  });

  it.each(["https://fora.example/p", "https://127.0.0.1/p", "//loja.example:443/p"])("não segue redirect para %s", async (location) => {
    mocks.fetch.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location } }));
    await expect(coletarHtml(url, politica)).rejects.toMatchObject({ code: "REGRA_INVALIDA" });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("para no quarto redirect", async () => {
    mocks.fetch.mockImplementation(() => new Response(null, { status: 302, headers: { location: "/produto" } }));
    await expect(coletarHtml(url, politica)).rejects.toMatchObject({ code: "REGRA_INVALIDA" });
    expect(mocks.fetch).toHaveBeenCalledTimes(4);
  });

  it("limita corpo mesmo sem Content-Length e rejeita MIME e compressão", async () => {
    for (const resposta of [new Response("x".repeat(2 * 1024 * 1024 + 1), { headers: { "content-type": "text/html" } }),
      new Response("x", { headers: { "content-type": "application/pdf" } }),
      new Response("x", { headers: { "content-type": "text/html", "content-encoding": "gzip" } })]) {
      mocks.fetch.mockResolvedValueOnce(resposta);
      await expect(coletarHtml(url, politica)).rejects.toMatchObject({ code: "INDISPONIVEL" });
    }
    mocks.fetch.mockResolvedValueOnce(new Response("<p>ok</p>", { headers: { "content-type": "text/html; charset=utf-8" } }));
    await expect(coletarHtml(url, politica)).resolves.toEqual({ url, html: "<p>ok</p>" });
  });
});
