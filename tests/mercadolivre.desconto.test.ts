import { describe, expect, it } from "vitest";
import { discountPercent } from "@/modules/mercadolivre/desconto";

describe("discountPercent", () => {
  it("calcula o percentual de desconto arredondando para baixo", () => {
    expect(discountPercent(8000, 10000)).toBe(20);
    expect(discountPercent(24990, 34990)).toBe(28);
    expect(discountPercent(999, 1000)).toBe(0);
  });

  it("devolve null para dados invalidos ou sem desconto", () => {
    for (const [price, original] of [
      [10000, 10000], [10000, 9000], [null, 10000], [10000, undefined], [0, 10000],
      [10000, 0], [-1, 10000], [Number.NaN, 10000], [Number.POSITIVE_INFINITY, 10000], [100, 0],
    ] as const) {
      expect(discountPercent(price, original)).toBeNull();
    }
  });
});
