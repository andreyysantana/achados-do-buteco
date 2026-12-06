// Calculo puro do percentual de desconto. Sempre arredonda para baixo, de modo
// que 10% de desconto real nunca vira 11%. Devolve null para dados invalidos.
export function discountPercent(
  price: number | null | undefined,
  originalPrice: number | null | undefined,
): number | null {
  if (typeof price !== "number" || typeof originalPrice !== "number") return null;
  if (!Number.isFinite(price) || !Number.isFinite(originalPrice)) return null;
  if (price <= 0 || originalPrice <= 0 || originalPrice <= price) return null;
  const percentual = Math.floor(((originalPrice - price) / originalPrice) * 100);
  return percentual >= 0 && percentual < 100 ? percentual : null;
}
