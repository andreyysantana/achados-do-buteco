import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const guarda = vi.hoisted(() => ({ origem: vi.fn(), moderador: vi.fn() }));
const config = vi.hoisted(() => ({ lerConfigMl: vi.fn() }));
const servico = vi.hoisted(() => ({ consultarMercadoLivre: vi.fn() }));
vi.mock("@/modules/identidade", () => ({ validarOrigemMutacao: guarda.origem, exigirModerador: guarda.moderador }));
vi.mock("@/modules/mercadolivre/config", () => config);
vi.mock("@/modules/mercadolivre/servico", async () => {
  const { z } = await import("zod");
  return {
    entradaLookup: z.strictObject({
      url: z.string().max(2048).optional(),
      catalogId: z.string().max(80).optional(),
      q: z.string().trim().min(1).max(200).optional(),
      manual: z.record(z.string(), z.unknown()).optional(),
    }).refine((v) => v.url !== undefined || v.catalogId !== undefined || v.q !== undefined),
    consultarMercadoLivre: servico.consultarMercadoLivre,
  };
});

const { POST } = await import("@/app/api/mercadolivre/lookup/route");

const request = (body: unknown) => new Request("http://app.invalid/api/mercadolivre/lookup", {
  method: "POST", headers: { "content-type": "application/json", origin: "http://app.invalid" }, body: JSON.stringify(body),
});
const ligada = { habilitada: true, clientId: "id", clientSecret: "s", redirectUri: "https://a.example/cb",
  siteId: "MLB", tokenKey: "x".repeat(40), cacheTtlSegundos: 60 };

beforeEach(() => {
  vi.resetAllMocks();
  guarda.moderador.mockResolvedValue({ id: "mod-1" });
  config.lerConfigMl.mockReturnValue(ligada);
});

describe("POST /api/mercadolivre/lookup", () => {
  it("exige origem valida e moderador antes de consultar", async () => {
    const { ErroContrato } = await import("@/modules/contratos");
    guarda.origem.mockRejectedValueOnce(new ErroContrato("SEM_PERMISSAO"));
    const res = await POST(request({ url: "https://mercadolivre.com/sec/2abcde" }));
    expect(res.status).toBe(403);
    expect(servico.consultarMercadoLivre).not.toHaveBeenCalled();
  });

  it("bloqueia a feature desligada", async () => {
    config.lerConfigMl.mockReturnValueOnce({ habilitada: false });
    const res = await POST(request({ url: "https://mercadolivre.com/sec/2abcde" }));
    expect(res.status).toBe(503);
    expect(servico.consultarMercadoLivre).not.toHaveBeenCalled();
  });

  it("rejeita corpo sem url/catalogId/q", async () => {
    const res = await POST(request({ manual: { title: "x" } }));
    expect(res.status).toBe(400);
    expect(servico.consultarMercadoLivre).not.toHaveBeenCalled();
  });

  it("devolve DadosML sem erro fatal mesmo quando a fonte falha", async () => {
    servico.consultarMercadoLivre.mockResolvedValueOnce({ dados: { title: "X", price: 100 }, fonte: "manual" });
    const res = await POST(request({ url: "https://www.mercadolivre.com.br/x/p/MLB1234567" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ dados: { title: "X", price: 100 }, fonte: "manual" });
  });
});
