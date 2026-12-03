import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ||= "postgres://usuario:senha@127.0.0.1:65432/teste";

const cargos = {
  gerente: "123456789012345675",
  admin1: "123456789012345676",
  admin2: "123456789012345677",
};

const base = {
  BETTER_AUTH_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "troque-este-segredo-em-producao-com-no-minimo-32-caracteres",
  DISCORD_CLIENT_ID: "123456789012345674",
  DISCORD_CLIENT_SECRET: "ficticio-para-teste",
  DISCORD_GUILD_ID: "123456789012345671",
  DISCORD_MANAGER_ROLE_IDS: cargos.gerente,
  DISCORD_ADMIN_ROLE_IDS: `${cargos.admin1}, ${cargos.admin2}`,
  DISCORD_MOD_ROLE_IDS: "",
  NODE_ENV: "production",
};

describe("configuração de identidade", () => {
  it("aceita HTTP em loopback mesmo em produção e une Gerente + Admin", async () => {
    const { configuracaoIdentidade } = await import("../src/modules/identidade/auth");
    const config = configuracaoIdentidade(base);
    expect(config).not.toBeNull();
    expect(config?.origem).toBe("http://localhost:3000");
    expect(config?.cookiesSeguros).toBe(false);
    expect(config?.cargosModeracao).toEqual([cargos.gerente, cargos.admin1, cargos.admin2]);
  });

  it("trata 127.0.0.1 como loopback", async () => {
    const { configuracaoIdentidade } = await import("../src/modules/identidade/auth");
    expect(configuracaoIdentidade({ ...base, BETTER_AUTH_URL: "http://127.0.0.1:3000" })?.origem)
      .toBe("http://127.0.0.1:3000");
  });

  it("rejeita HTTP fora de loopback em produção", async () => {
    const { configuracaoIdentidade } = await import("../src/modules/identidade/auth");
    expect(configuracaoIdentidade({ ...base, BETTER_AUTH_URL: "http://app.example.com" })).toBeNull();
  });

  it("exige segredo próprio apenas em produção fora de loopback", async () => {
    const { configuracaoIdentidade } = await import("../src/modules/identidade/auth");
    expect(configuracaoIdentidade({ ...base, BETTER_AUTH_URL: "https://app.example.com" })).toBeNull();
    expect(configuracaoIdentidade({
      ...base,
      BETTER_AUTH_URL: "https://app.example.com",
      BETTER_AUTH_SECRET: "x".repeat(40),
    })).not.toBeNull();
  });

  it("desabilita quando faltam credenciais do Discord", async () => {
    const { configuracaoIdentidade } = await import("../src/modules/identidade/auth");
    expect(configuracaoIdentidade({ ...base, DISCORD_CLIENT_ID: undefined, DISCORD_CLIENT_SECRET: undefined })).toBeNull();
  });

  it("não autoriza moderação quando os cargos estão vazios", async () => {
    const { configuracaoIdentidade } = await import("../src/modules/identidade/auth");
    const config = configuracaoIdentidade({
      ...base,
      DISCORD_MANAGER_ROLE_IDS: "",
      DISCORD_ADMIN_ROLE_IDS: "",
    });
    expect(config?.cargosModeracao).toEqual([]);
  });
});
