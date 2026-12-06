import { describe, expect, it, vi } from "vitest";
import { criarEstado, validarEstado } from "@/modules/mercadolivre/estado";

vi.mock("server-only", () => ({}));
const chave = "chave-de-teste-com-no-minimo-32-caracteres-ok";

describe("state OAuth do Mercado Livre", () => {
  it("aceita um state recem-emitido com a assinatura correta", () => {
    const agora = 1_800_000_000_000;
    const estado = criarEstado(chave, agora);
    expect(validarEstado(estado, chave, agora + 1000)).toMatch(/^[\w-]+$/);
  });

  it("rejeita state ausente, curto, adulterado ou de outra chave", () => {
    const agora = 1_800_000_000_000;
    const estado = criarEstado(chave, agora);
    expect(() => validarEstado(undefined, chave, agora)).toThrow("ENTRADA_INVALIDA");
    expect(() => validarEstado("sem-ponto", chave, agora)).toThrow("ENTRADA_INVALIDA");
    expect(() => validarEstado(`${estado}x`, chave, agora)).toThrow("ENTRADA_INVALIDA");
    expect(() => validarEstado(estado, "outra-chave-com-32-caracteres-ou-mais", agora)).toThrow("ENTRADA_INVALIDA");
    const [corpo, assinatura] = estado.split(".");
    const adulterado = `${corpo}x.${assinatura}`;
    expect(() => validarEstado(adulterado, chave, agora)).toThrow("ENTRADA_INVALIDA");
  });

  it("rejeita state expirado e emissao no futuro distante", () => {
    const agora = 1_800_000_000_000;
    const estado = criarEstado(chave, agora);
    expect(() => validarEstado(estado, chave, agora + 11 * 60 * 1000)).toThrow("ENTRADA_INVALIDA");
    expect(() => validarEstado(estado, chave, agora - 5 * 60 * 1000)).toThrow("ENTRADA_INVALIDA");
  });
});
