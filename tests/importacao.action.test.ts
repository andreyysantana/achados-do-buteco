import { beforeEach, expect, it, vi } from "vitest";
import { falha, urlHttps, uuid } from "@/modules/contratos";
import { importarPorUrl } from "@/modules/importacao/actions";

const mock = vi.hoisted(() => ({ origem: vi.fn(), ator: vi.fn(), config: vi.fn(), comando: vi.fn(), headers: vi.fn(), cache: vi.fn() }));
vi.mock("next/headers", () => ({ headers: mock.headers }));
vi.mock("next/cache", () => ({ revalidatePath: mock.cache }));
vi.mock("@/modules/identidade", () => ({ validarOrigemMutacao: mock.origem, exigirModerador: mock.ator }));
vi.mock("@/modules/ia/config", () => ({ lerConfigImportacao: mock.config }));
vi.mock("@/modules/importacao/comandos", async () => {
  const { z } = await import("zod");
  return { entradaImportacao: z.strictObject({ url: urlHttps, lojaId: uuid }), importarRascunho: mock.comando };
});

const entrada = { url: "https://loja.example/p", lojaId: "1cdc2b9f-4ce8-4bb1-8cdf-b3939a134e55" };
beforeEach(() => {
  vi.resetAllMocks();
  mock.headers.mockResolvedValue(new Headers({ "sec-fetch-site": "same-origin" }));
  mock.ator.mockResolvedValue({ id: crypto.randomUUID() });
  mock.config.mockReturnValue({ habilitada: true });
  mock.comando.mockResolvedValue({ productId: entrada.lojaId, estado: "needs_review", reutilizado: false });
});

it("não aciona coleta sem origem e parentesco corretos ou sem Gerente/Admin", async () => {
  mock.origem.mockImplementationOnce(() => falha("SEM_PERMISSAO"));
  await expect(importarPorUrl(entrada)).resolves.toMatchObject({ error: { status: 403 } });
  expect(mock.ator).not.toHaveBeenCalled();
  mock.headers.mockResolvedValueOnce(new Headers({ "sec-fetch-site": "same-site" }));
  await expect(importarPorUrl(entrada)).resolves.toMatchObject({ error: { status: 403 } });
  mock.ator.mockImplementationOnce(() => falha("SEM_PERMISSAO"));
  await expect(importarPorUrl(entrada)).resolves.toMatchObject({ error: { status: 403 } });
  expect(mock.comando).not.toHaveBeenCalled();
});

it("bloqueia a feature desativada e dados extras vindos do cliente", async () => {
  mock.config.mockReturnValueOnce({ habilitada: false });
  await expect(importarPorUrl(entrada)).resolves.toMatchObject({ error: { status: 503 } });
  const comAtorForjado = { ...entrada, ator: "forjado" };
  await expect(importarPorUrl(comAtorForjado)).resolves.toMatchObject({ error: { status: 400 } });
  expect(mock.comando).not.toHaveBeenCalled();
});

it("limita por conta e retorna o ID sem publicar nem invalidar páginas públicas", async () => {
  for (let i = 0; i < 5; i++) await expect(importarPorUrl(entrada)).resolves.toMatchObject({ ok: true, data: { productId: entrada.lojaId } });
  await expect(importarPorUrl(entrada)).resolves.toMatchObject({ error: { code: "LIMITE_EXCEDIDO", status: 429 } });
  expect(mock.comando).toHaveBeenCalledTimes(5);
  expect(mock.cache.mock.calls.every(([path]) => path === "/admin/produtos")).toBe(true);
  mock.ator.mockResolvedValueOnce({ id: "outra-conta" });
  await expect(importarPorUrl(entrada)).resolves.toMatchObject({ ok: true });
});
