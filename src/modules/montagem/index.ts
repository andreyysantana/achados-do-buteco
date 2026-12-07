import { type Banco, db } from "../../db";
import { listarCardsPorCategorias, type ProdutoCard } from "../catalogo";
import { SLOTS, type ChaveSlot, type SelecaoMontagem } from "./slots";

export { SLOTS } from "./slots";
export type { ChaveSlot, SelecaoMontagem, SlotMontagem } from "./slots";
export { lerSelecaoMontagem } from "./selecao";
export { ofertasDisponiveis, urlSaidaOferta } from "./ofertas";

export type SlotResolvido = {
  chave: ChaveSlot;
  rotulo: string;
  categoria: ProdutoCard["categoria"] | null;
  opcoes: ProdutoCard[];
  escolhido: ProdutoCard | null;
};

export type ResultadoMontagem = {
  slots: SlotResolvido[];
  selecionados: Partial<Record<ChaveSlot, ProdutoCard>>;
  totalCentavos: number;
  faltando: ChaveSlot[];
};

export async function montarMontagem(
  selecao: SelecaoMontagem = {},
  banco: Banco = db,
): Promise<ResultadoMontagem> {
  const cards = await listarCardsPorCategorias(
    SLOTS.map((slot) => slot.categoriaSlug),
    banco,
  );
  const cardsPorSlug = Map.groupBy(cards, (card) => card.categoria.slug);

  const slots: SlotResolvido[] = SLOTS.map((slot) => {
    const opcoes = cardsPorSlug.get(slot.categoriaSlug) ?? [];
    const idEscolhido = selecao[slot.chave];
    const escolhido = opcoes.find((card) => card.id === idEscolhido) ?? null;
    return {
      chave: slot.chave,
      rotulo: slot.rotulo,
      categoria: opcoes[0]?.categoria ?? null,
      opcoes,
      escolhido,
    };
  });

  const selecionados: Partial<Record<ChaveSlot, ProdutoCard>> = {};
  let totalCentavos = 0;
  const faltando: ChaveSlot[] = [];
  for (const slot of slots) {
    if (!slot.escolhido) {
      faltando.push(slot.chave);
      continue;
    }
    selecionados[slot.chave] = slot.escolhido;
    totalCentavos += slot.escolhido.melhorOferta?.precoAtualCentavos ?? 0;
  }

  return { slots, selecionados, totalCentavos, faltando };
}
