import { z } from "zod";
import { falha, validar } from "../contratos";

const consulta = z.strictObject({ q: z.string().trim().min(1).max(120).refine((v) => !v.includes("\0")),
  tipo: z.enum(["produto", "categoria", "guia"]).optional() });
export type ConsultaBusca = z.output<typeof consulta>;
export type ItemBusca = { id: string; titulo: string; slug: string; url: string };
export type ResultadoBusca = { produtos: ItemBusca[]; categorias: ItemBusca[]; guias: ItemBusca[] };

export function lerConsultaBusca(params: URLSearchParams) {
  const dados: Record<string, string> = {};
  for (const [chave, valor] of params) {
    if ((chave !== "q" && chave !== "tipo") || Object.hasOwn(dados, chave)) falha("ENTRADA_INVALIDA");
    dados[chave] = valor;
  }
  return validar(consulta, dados);
}
