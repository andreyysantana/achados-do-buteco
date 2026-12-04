import "server-only";
import { z } from "zod";
import { falha, slugValido, urlHttps, uuid } from "../contratos";
import { textoEditorial } from "./contratos";

const anuncio = z.strictObject({
  urlColeta: urlHttps,
  urlAfiliada: urlHttps.refine((v) => !/^https:\/\/[^/?#]*:/i.test(v) && !v.includes("#")),
  rotuloAfiliado: textoEditorial(200),
  anuncioRef: textoEditorial(200),
  sku: textoEditorial(200),
  vendedor: textoEditorial(200).optional(),
});

const perfil = z.strictObject({
  hosts: z.array(z.string().max(253).regex(/^[a-z\d-]+(?:\.[a-z\d-]+)+$/i)).min(1).max(20),
  removerTracking: z.array(z.string().regex(/^[a-z\d_-]+$/i).max(80)).max(40).default([]),
  categoriaSlug: slugValido,
  // Referência operacional à autorização da fonte para coletar, reter e, se usada, enviar evidência à IA.
  autorizacaoRef: textoEditorial(200),
  retencaoDias: z.number().int().min(1).max(30).default(30),
  anuncios: z.array(anuncio).max(200).default([])
    .refine((itens) => new Set(itens.map((item) => item.urlColeta)).size === itens.length),
});
const perfis = z.record(uuid, perfil);
export type PerfilImportacao = z.output<typeof perfil>;

export function perfisImportacao() {
  const raw = process.env.IMPORTACAO_PERFIS_JSON;
  if (!raw) return undefined;
  if (Buffer.byteLength(raw) > 256 * 1024) falha("INDISPONIVEL");
  try { return perfis.parse(JSON.parse(raw)); }
  catch { falha("INDISPONIVEL"); }
}

export const perfilImportacao = (lojaId: string) => perfisImportacao()?.[lojaId];
