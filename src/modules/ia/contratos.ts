import { z } from "zod";
import { slugValido } from "../contratos";
import { chaveSpec, evidenciasEditoriais, fatosImportacaoV1, idEvidencia, textoEditorial } from "../importacao/contratos";

const referencias = z.array(idEvidencia).min(1).max(5).refine((ids) => new Set(ids).size === ids.length);
const sugestao = (valor: z.ZodString) => z.strictObject({ valor, evidencias: referencias });
const textoSugerido = (max: number) => textoEditorial(max).refine((v) => !/^(?:n\/?a|0|não informado|sem informação|desconhecido)$/i.test(v));
const lista = (valor: z.ZodString) => z.array(sugestao(valor)).max(12)
  .refine((itens) => new Set(itens.map((item) => item.valor.toLowerCase())).size === itens.length).nullish();

export const sugestaoEditorialV1 = z.strictObject({
  schemaVersion: z.literal(1),
  titulo: sugestao(textoSugerido(160)).nullish(),
  resumoEditorial: sugestao(textoSugerido(1000)).nullish(),
  specs: z.record(chaveSpec, sugestao(textoSugerido(200))).refine((v) => Object.keys(v).length <= 40).nullish(),
  pros: lista(textoSugerido(240)),
  contras: lista(textoSugerido(240)),
  checks: lista(textoSugerido(240)),
  tags: lista(slugValido.max(40).refine((v) => !/^(?:0|na|n-a|sem-informacao|desconhecido)$/.test(v))),
});

export const candidatoImportacaoV1 = z.strictObject({
  schemaVersion: z.literal(1),
  fatos: fatosImportacaoV1,
  sugestao: sugestaoEditorialV1.nullable(),
  evidencias: evidenciasEditoriais,
});

export type SugestaoEditorialV1 = z.infer<typeof sugestaoEditorialV1>;
export type CandidatoImportacaoV1 = z.infer<typeof candidatoImportacaoV1>;
