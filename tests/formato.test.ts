import { describe, expect, it } from "vitest";

import { formatarTagExibicao } from "../src/lib/formato";

describe("formatarTagExibicao", () => {
  it("capitaliza a primeira letra", () => {
    expect(formatarTagExibicao("iluminacao")).toBe("Iluminacao");
  });

  it("troca hifens por espacos", () => {
    expect(formatarTagExibicao("home-office")).toBe("Home office");
  });

  it("troca underscores por espacos", () => {
    expect(formatarTagExibicao("placa_de_video")).toBe("Placa de video");
  });

  it("preserva letras ja maiusculas", () => {
    expect(formatarTagExibicao("LED")).toBe("LED");
  });

  it("nao quebra com tag vazia", () => {
    expect(formatarTagExibicao("")).toBe("");
  });
});
