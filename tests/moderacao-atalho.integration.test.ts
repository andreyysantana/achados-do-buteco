import { makeSignature, symmetricEncrypt } from "better-auth/crypto";
import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

const cabecalhos = vi.hoisted(() => ({ valor: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => cabecalhos.valor }));

describe.skipIf(!process.env.DATABASE_URL || process.env.DEMO_SEED_ENABLED !== "true")("visibilidade do atalho de moderação", () => {
  afterAll(async () => (await import("../src/db")).pool.end());

  it("libera para Gerente/Admin e oculta para membro sem cargo", async () => {
    const { db, schema } = await import("../src/db");
    const origem = "http://localhost:4173";
    const guilda = "123456789012345681";
    const gerente = "123456789012345682";
    const admin = "123456789012345683";
    const semCargo = "123456789012345684";
    const secret = "segredo-para-teste-automatizado-de-identidade";
    vi.stubEnv("BETTER_AUTH_URL", origem);
    vi.stubEnv("BETTER_AUTH_SECRET", secret);
    vi.stubEnv("DISCORD_CLIENT_ID", "123456789012345685");
    vi.stubEnv("DISCORD_CLIENT_SECRET", "ficticio-para-teste");
    vi.stubEnv("DISCORD_GUILD_ID", guilda);
    vi.stubEnv("DISCORD_MANAGER_ROLE_IDS", gerente);
    vi.stubEnv("DISCORD_ADMIN_ROLE_IDS", admin);
    vi.stubEnv("DISCORD_MOD_ROLE_IDS", "");
    vi.stubEnv("MEMBERSHIP_TTL_SECONDS", "300");

    const { auth } = await import("../src/modules/identidade/auth");
    const { exigirAcesso } = await import("../src/modules/identidade");
    const { tentar } = await import("../src/lib/acesso");
    const ctx = await auth!.$context;

    const ids: string[] = [];
    const criarSessao = async (discordId: string) => {
      const id = crypto.randomUUID();
      const token = crypto.randomUUID();
      await db.insert(schema.user).values({ id, name: "Membro fictício", email: `${id}@example.invalid` });
      await db.insert(schema.account).values({ id: crypto.randomUUID(), accountId: discordId, providerId: "discord", userId: id,
        accessToken: await symmetricEncrypt({ key: ctx.secretConfig, data: "token-ficticio-discord" }), scope: "identify,email,guilds.members.read" });
      await db.insert(schema.session).values({ id: crypto.randomUUID(), userId: id, token, expiresAt: new Date(Date.now() + 60000) });
      const valor = `${token}.${await makeSignature(token, secret)}`;
      ids.push(id);
      return `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(valor)}`;
    };
    const cargoDe = async (discordId: string, roles: string[]) => {
      vi.stubGlobal("fetch", vi.fn(async () => Response.json({ user: { id: discordId }, roles })));
      const cookie = await criarSessao(discordId);
      cabecalhos.valor = new Headers({ cookie });
      return tentar(() => exigirAcesso("A"));
    };

    try {
      const comoGerente = await cargoDe("123456789012345686", [gerente]);
      expect(comoGerente.ok).toBe(true);

      const comoAdmin = await cargoDe("123456789012345687", [admin]);
      expect(comoAdmin.ok).toBe(true);

      const semCargoResultado = await cargoDe("123456789012345688", [semCargo]);
      expect(semCargoResultado.ok).toBe(false);
      if (!semCargoResultado.ok) expect(semCargoResultado.tipo).toBe("sem_permissao");
    } finally {
      if (ids.length) await db.delete(schema.user).where(inArray(schema.user.id, ids));
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
