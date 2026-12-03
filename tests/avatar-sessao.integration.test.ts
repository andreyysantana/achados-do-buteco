import { makeSignature } from "better-auth/crypto";
import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

const cabecalhos = vi.hoisted(() => ({ valor: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => cabecalhos.valor }));

describe.skipIf(!process.env.DATABASE_URL || process.env.DEMO_SEED_ENABLED !== "true")("avatar da sessão no cabeçalho", () => {
  afterAll(async () => (await import("../src/db")).pool.end());

  it("usa a imagem da sessão sem consultar o Discord e retorna null quando ausente", async () => {
    const { db, schema } = await import("../src/db");
    const origem = "http://localhost:4173";
    const secret = "segredo-para-teste-automatizado-de-identidade";
    vi.stubEnv("BETTER_AUTH_URL", origem);
    vi.stubEnv("BETTER_AUTH_SECRET", secret);
    vi.stubEnv("DISCORD_CLIENT_ID", "123456789012345691");
    vi.stubEnv("DISCORD_CLIENT_SECRET", "ficticio-para-teste");
    vi.stubEnv("DISCORD_GUILD_ID", "123456789012345692");
    vi.stubEnv("DISCORD_MANAGER_ROLE_IDS", "");
    vi.stubEnv("DISCORD_ADMIN_ROLE_IDS", "");
    vi.stubEnv("DISCORD_MOD_ROLE_IDS", "");

    const { auth } = await import("../src/modules/identidade/auth");
    const { usuarioAtual } = await import("../src/modules/identidade");
    const ctx = await auth!.$context;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const ids: string[] = [];

    const criarSessao = async (nome: string, imagem: string | null) => {
      const id = crypto.randomUUID();
      const token = crypto.randomUUID();
      ids.push(id);
      await db.insert(schema.user).values({ id, name: nome, email: `${id}@example.invalid`, image: imagem });
      await db.insert(schema.session).values({ id: crypto.randomUUID(), userId: id, token, expiresAt: new Date(Date.now() + 60000) });
      const valor = `${token}.${await makeSignature(token, secret)}`;
      return { id, cookie: `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(valor)}` };
    };

    try {
      const avatar = "https://cdn.discordapp.com/avatars/123456789012345693/abc.png";
      const comAvatar = await criarSessao("Membro com avatar", avatar);
      cabecalhos.valor = new Headers({ cookie: comAvatar.cookie });
      await expect(usuarioAtual()).resolves.toEqual({ id: comAvatar.id, nome: "Membro com avatar", imagem: avatar });

      const semAvatar = await criarSessao("Membro sem avatar", null);
      cabecalhos.valor = new Headers({ cookie: semAvatar.cookie });
      await expect(usuarioAtual()).resolves.toEqual({ id: semAvatar.id, nome: "Membro sem avatar", imagem: null });

      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      if (ids.length) await db.delete(schema.user).where(inArray(schema.user.id, ids));
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
