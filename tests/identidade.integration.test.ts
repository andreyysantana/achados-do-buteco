import { makeSignature, symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

const cabecalhos = vi.hoisted(() => ({ valor: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => cabecalhos.valor }));

describe.skipIf(!process.env.DATABASE_URL || process.env.DEMO_SEED_ENABLED !== "true")("sessão Better Auth e Discord simulado", () => {
  afterAll(async () => (await import("../src/db")).pool.end());

  it("usa o ID de conta local para o token, confirma cargo no Discord e rejeita origem externa", async () => {
    const { db, schema } = await import("../src/db");
    const origem = "http://localhost:4173";
    const guilda = "123456789012345671";
    const discordId = "123456789012345672";
    const cargo = "123456789012345673";
    const secret = "segredo-para-teste-automatizado-de-identidade";
    vi.stubEnv("BETTER_AUTH_URL", origem);
    vi.stubEnv("BETTER_AUTH_SECRET", secret);
    vi.stubEnv("DISCORD_CLIENT_ID", "123456789012345674");
    vi.stubEnv("DISCORD_CLIENT_SECRET", "ficticio-para-teste");
    vi.stubEnv("DISCORD_GUILD_ID", guilda);
    vi.stubEnv("DISCORD_MANAGER_ROLE_IDS", cargo);
    vi.stubEnv("DISCORD_ADMIN_ROLE_IDS", "123456789012345678");
    vi.stubEnv("DISCORD_MOD_ROLE_IDS", "");
    vi.stubEnv("MEMBERSHIP_TTL_SECONDS", "300");
    vi.stubEnv("DISCORD_INVITE_URL", "https://discord.gg/exemplo");
    const id = crypto.randomUUID();
    const token = crypto.randomUUID();
    try {
      const { auth } = await import("../src/modules/identidade/auth");
      const { exigirModerador, estadoEntrar } = await import("../src/modules/identidade");
      const { POST } = await import("../src/app/api/auth/[...all]/route");
      const ctx = await auth!.$context;
      expect(ctx.authCookies.sessionToken.attributes).toMatchObject({ sameSite: "lax", httpOnly: true, secure: false });
      await db.insert(schema.user).values({ id, name: "Membro fictício", email: `${id}@example.invalid` });
      await db.insert(schema.account).values({ id: crypto.randomUUID(), accountId: discordId, providerId: "discord", userId: id,
        accessToken: await symmetricEncrypt({ key: ctx.secretConfig, data: "token-ficticio-discord" }), scope: "identify,email,guilds.members.read" });
      await db.insert(schema.session).values({ id: crypto.randomUUID(), userId: id, token, expiresAt: new Date(Date.now() + 60000) });
      const valor = `${token}.${await makeSignature(token, secret)}`;
      cabecalhos.valor = new Headers({ cookie: `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(valor)}` });
      const discord = vi.fn(async () => Response.json({ user: { id: discordId }, roles: [cargo] }));
      vi.stubGlobal("fetch", discord);

      await expect(estadoEntrar("/produtos")).resolves.toMatchObject({ estado: "membro", retorno: "/produtos" });
      await expect(exigirModerador()).resolves.toEqual({ id, nome: "Membro fictício" });
      expect(discord).toHaveBeenCalledTimes(1);
      expect(discord).toHaveBeenCalledWith(`https://discord.com/api/v10/users/@me/guilds/${guilda}/member`, expect.objectContaining({ headers: { Authorization: "Bearer token-ficticio-discord" } }));

      const entrar = (origin: string, callbackURL: string) => POST(new Request(`${origem}/api/auth/sign-in/social`, { method: "POST",
        headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ provider: "discord", callbackURL, disableRedirect: true }) }));
      expect((await entrar("https://externo.example", "/produtos")).status).toBe(403);
      expect((await entrar(origem, "//externo.example")).status).toBe(400);
      const inicio = await entrar(origem, "/produtos");
      expect(inicio.status).toBe(200);
      const destino = new URL((await inicio.json()).url);
      expect(destino.hostname).toBe("discord.com");
      expect(new Set(destino.searchParams.get("scope")?.split(" "))).toEqual(new Set(["identify", "email", "guilds.members.read"]));
      expect(destino.searchParams.get("state")).toBeTruthy();

      vi.stubEnv("RATE_LIMIT_TRUST_PROXY", "true");
      const postLimitada = (path: string, ip: string) => POST(new Request(`${origem}/api/auth/${path}`, {
        method: "POST", headers: { origin: origem, "content-type": "application/json", "x-forwarded-for": ip }, body: "{}",
      }));
      for (let i = 0; i < 10; i++) expect((await postLimitada("sign-in/social", "192.0.2.91")).status).toBe(400);
      const loginLimitado = await postLimitada("sign-in/social", "192.0.2.91");
      expect(loginLimitado.status).toBe(429);
      expect(Number(loginLimitado.headers.get("retry-after"))).toBeGreaterThan(0);
      expect((await postLimitada("sign-in/social", "192.0.2.92")).status).toBe(400);
      for (let i = 0; i < 20; i++) expect((await postLimitada("sign-out", "192.0.2.91")).status).not.toBe(429);
      expect((await postLimitada("sign-out", "192.0.2.91")).status).toBe(429);
    } finally {
      await db.delete(schema.user).where(eq(schema.user.id, id));
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
