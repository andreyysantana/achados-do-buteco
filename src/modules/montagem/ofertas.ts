import type { ProdutoCard } from "../catalogo";
import type { ChaveSlot } from "./slots";

export function urlSaidaOferta(card: ProdutoCard | null | undefined): string | null {
  if (!card || card.estadoOferta !== "ativa" || !card.melhorOferta?.id) return null;
  return `/api/ofertas/${card.melhorOferta.id}/saida`;
}

export function ofertasDisponiveis(
  selecionados: Partial<Record<ChaveSlot, ProdutoCard>>,
): ProdutoCard[] {
  return Object.values(selecionados).filter(
    (card): card is ProdutoCard => Boolean(card) && urlSaidaOferta(card) !== null,
  );
}
