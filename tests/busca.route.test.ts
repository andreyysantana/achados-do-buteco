import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/busca/route";

const buscar = vi.hoisted(() => vi.fn());
vi.mock("@/modules/busca", () => ({ buscar }));
const request = (query: string, ip: string) => new Request(`http://app.invalid/api/busca${query}`, { headers: { "x-forwarded-for": ip } });
afterEach(() => vi.unstubAllEnvs());

it("rejeita parâmetros inválidos e repetidos e normaliza a consulta válida", async () => {
  vi.stubEnv("RATE_LIMIT_TRUST_PROXY", "true");
  for (const entrada of ["", "?q=++", "?q=x&q=y", "?q=x&tipo=guia&tipo=guia", "?q=x&outro=1", "?q=x&tipo=loja", `?q=${"x".repeat(121)}`]) {
    const res = await GET(request(entrada, "203.0.113.11"));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "ENTRADA_INVALIDA", status: 400 } });
  }
  expect(buscar).not.toHaveBeenCalled();
  buscar.mockResolvedValueOnce({ produtos: [], categorias: [], guias: [] });
  const res = await GET(request("?q=+A%C3%A7%C3%A3o+&tipo=guia", "203.0.113.11"));
  expect(res.status).toBe(200);
  expect(buscar).toHaveBeenLastCalledWith({ q: "Ação", tipo: "guia" });
  expect(res.headers.get("cache-control")).toBe("no-store");
});

it("limita a 60 por origem, devolve Retry-After e sanitiza falha de banco", async () => {
  vi.stubEnv("RATE_LIMIT_TRUST_PROXY", "true");
  buscar.mockResolvedValue({ produtos: [], categorias: [], guias: [] });
  for (let i = 0; i < 60; i++) expect((await GET(request("?q=x", "203.0.113.12"))).status).toBe(200);
  const limite = await GET(request("?q=x", "198.51.100.11, ::ffff:203.0.113.12"));
  expect(limite.status).toBe(429);
  expect(Number(limite.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(await limite.json()).toMatchObject({ error: { code: "LIMITE_EXCEDIDO", status: 429 } });
  buscar.mockRejectedValueOnce(Object.assign(new Error("detalhe interno"), { code: "ECONNREFUSED" }));
  const falha = await GET(request("?q=x", "203.0.113.13"));
  expect(falha.status).toBe(503);
  expect(await falha.json()).toEqual({ error: { code: "INDISPONIVEL", status: 503 } });
});

it("não confia em cabeçalho forjado nem usa balde anônimo no modo público", async () => {
  vi.stubEnv("BUSCA_EXIGIR_PROXY", "true");
  vi.stubEnv("RATE_LIMIT_TRUST_PROXY", "false");
  expect((await GET(request("?q=x", "203.0.113.14"))).status).toBe(503);
  vi.stubEnv("RATE_LIMIT_TRUST_PROXY", "true");
  expect((await GET(request("?q=x", "inválido"))).status).toBe(503);
  expect((await GET(request("?q=x", "203.0.113.14"))).status).toBe(200);
});
