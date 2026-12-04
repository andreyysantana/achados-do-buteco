import { db } from "../../db";
import { buscarCategorias, buscarProdutos } from "../catalogo/busca";
import { buscarGuias } from "../guias/busca";
import type { ConsultaBusca, ResultadoBusca } from "./contrato";

export async function buscar({ q, tipo }: ConsultaBusca): Promise<ResultadoBusca> {
  const [produtos, categorias, guias] = await Promise.all([
    !tipo || tipo === "produto" ? buscarProdutos(db, q) : [],
    !tipo || tipo === "categoria" ? buscarCategorias(db, q) : [],
    !tipo || tipo === "guia" ? buscarGuias(db, q) : [],
  ]);
  return { produtos, categorias, guias };
}
