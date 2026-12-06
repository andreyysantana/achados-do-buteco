import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dbState = vi.hoisted(() => ({
  linha: null as null | Record<string, unknown>,
  salvarCredencial: vi.fn(),
  deletar: vi.fn(),
}));

vi.mock("@/db", () => {
  const select = () => ({ from: () => ({ where: () => ({ limit: async () => (dbState.linha ? [dbState.linha] : []) }) }) });
  const insert = () => ({
    values: (v: unknown) => ({
      onConflictDoUpdate: async ({ set }: { set: Record<string, unknown> }) => {
        dbState.linha = { ...(dbState.linha ?? {}), ...(v as Record<string, unknown>), ...set };
        dbState.salvarCredencial(v, set);
      },
    }),
  });
  const del = () => ({ where: async () => { dbState.linha = null; dbState.deletar(); } });
  const transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn({ select, insert, delete: del });
  return { db: { transaction, select, insert, delete: del } };
});

vi.mock("@/db/schema", () => ({ mlCredenciais: { id: "id" } }));

vi.mock("drizzle-orm", async (importOriginal) => {
  const real = await importOriginal<typeof import("drizzle-orm")>();
  return { ...real, eq: () => "id=1" };
});

const fetchMock = vi.fn();

const { cifrar, decifrar, obterAccessToken } = await import("@/modules/mercadolivre/tokens");
const { limparSingleFlight } = await import("@/modules/mercadolivre/concorrencia");

const tokenKey = "chave-aes-de-teste-com-no-minimo-32-caracteres";
const config = {
  habilitada: true as const, oauthConfigurado: true, clientId: "id", clientSecret: "segredo", redirectUri: "https://app.example/api/mercadolivre/callback",
  siteId: "MLB", tokenKey, cacheTtlSegundos: 3600,
};

const cifrado = (token: string) => cifrar(token, tokenKey);
const futuro = (ms: number) => new Date(Date.now() + ms);

function definirCredencial(over: Record<string, unknown> = {}) {
  dbState.linha = {
    id: 1, mlUserId: "123", mlNickname: "buteco",
    accessTokenEnc: cifrado("access-antigo"), refreshTokenEnc: cifrado("refresh-1"),
    accessExpiresAt: futuro(6 * 3600 * 1000), refreshExpiresAt: null, scope: "read offline_access",
    createdAt: new Date(), updatedAt: new Date(), ...over,
  };
}

const respostaToken = (access: string, refresh: string, expiresIn = 21600) => Response.json({
  access_token: access, refresh_token: refresh, expires_in: expiresIn, scope: "read offline_access",
});

beforeEach(() => {
  vi.resetAllMocks();
  limparSingleFlight();
  dbState.linha = null;
  vi.stubGlobal("fetch", fetchMock);
});

describe("cifragem AES-256-GCM dos tokens", () => {
  it("cifra e decifra de forma reversivel e usa IV aleatorio", () => {
    const a = cifrar("token-secreto", tokenKey);
    const b = cifrar("token-secreto", tokenKey);
    expect(a).not.toBe(b);
    expect(a).not.toContain("token-secreto");
    expect(decifrar(a, tokenKey)).toBe("token-secreto");
  });

  it("falha ao decifrar com chave errada ou pacote adulterado", () => {
    const pacote = cifrar("token-secreto", tokenKey);
    expect(() => decifrar(pacote, "outra-chave-de-32-caracteres-para-testar-ok")).toThrow("INDISPONIVEL");
    expect(() => decifrar(`${pacote}x`, tokenKey)).toThrow("INDISPONIVEL");
    expect(() => decifrar("lixo", tokenKey)).toThrow("INDISPONIVEL");
  });
});

describe("access token e refresh rotativo", () => {
  it("reaproveita access valido sem chamar o provedor", async () => {
    definirCredencial();
    await expect(obterAccessToken(config)).resolves.toBe("access-antigo");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renova quando expirado e persiste o novo refresh_token antes de usar", async () => {
    definirCredencial({ accessExpiresAt: futuro(-1000) });
    fetchMock.mockResolvedValueOnce(respostaToken("access-novo", "refresh-2"));
    await expect(obterAccessToken(config)).resolves.toBe("access-novo");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, opcoes] = fetchMock.mock.calls[0];
    expect(opcoes.body).toContain("grant_type=refresh_token");
    expect(opcoes.body).toContain("refresh_token=refresh-1");
    expect(dbState.salvarCredencial).toHaveBeenCalledTimes(1);
    const [, set] = dbState.salvarCredencial.mock.calls[0];
    expect(decifrar(set.refreshTokenEnc, tokenKey)).toBe("refresh-2");
    expect(decifrar(set.accessTokenEnc, tokenKey)).toBe("access-novo");
  });

  it("single-flight: chamadas concorrentes disparam um unico refresh", async () => {
    definirCredencial({ accessExpiresAt: futuro(-1000) });
    let resolver!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => { resolver = resolve; }));
    const chamadas = [obterAccessToken(config), obterAccessToken(config), obterAccessToken(config)];
    resolver(respostaToken("access-novo", "refresh-2"));
    const tokens = await Promise.all(chamadas);
    expect(tokens).toEqual(["access-novo", "access-novo", "access-novo"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refresh recusado exige reconexao e remove a credencial", async () => {
    definirCredencial({ accessExpiresAt: futuro(-1000) });
    fetchMock.mockResolvedValueOnce(new Response("invalid_grant", { status: 400 }));
    await expect(obterAccessToken(config)).rejects.toMatchObject({ code: "RECONEXAO_NECESSARIA" });
    expect(dbState.deletar).toHaveBeenCalledTimes(1);
    expect(dbState.linha).toBeNull();
  });

  it("sem credencial salva exige reconexao sem chamar o provedor", async () => {
    await expect(obterAccessToken(config)).rejects.toMatchObject({ code: "RECONEXAO_NECESSARIA" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
