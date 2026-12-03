import { describe, expect, it } from "vitest";
import { chaveRequisicao, criarJanelaFixa } from "../src/modules/seguranca/rate-limit";

describe("rate limiting", () => {
  it("bloqueia até o fim da janela e limita a cardinalidade das chaves", () => {
    let agora = 1000;
    const tentar = criarJanelaFixa(2, 10000, 2, () => agora);
    tentar("a");
    tentar("a");
    expect(() => tentar("a")).toThrow(expect.objectContaining({ status: 429, retryAfter: 9 }));
    tentar("b");
    expect(() => tentar("c")).toThrow(expect.objectContaining({ status: 429 }));
    agora = 10000;
    expect(() => tentar("c")).not.toThrow();
    expect(() => tentar("a")).not.toThrow();
  });

  it("ignora cabeçalhos não confiáveis e não usa o prefixo controlado pelo cliente", () => {
    const forwarded = new Headers({ "x-forwarded-for": "192.0.2.123, 2001:0db8::1", "x-real-ip": "192.0.2.200" });
    expect(chaveRequisicao(forwarded, false)).toBe("compartilhada");
    expect(chaveRequisicao(forwarded, true)).toBe("[2001:db8::1]");
    forwarded.set("x-forwarded-for", "192.0.2.123, fe80::1%eth0");
    expect(chaveRequisicao(forwarded, true)).toBe("compartilhada");
  });
});
