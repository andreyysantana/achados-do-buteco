import { z } from "zod";
import { inteiroPositivo, texto } from "../contratos";

export const textoEditorial = (max: number) => texto(max).refine((v) =>
  !/[<>\p{Cc}\p{Cf}]|(?:https?:|javascript:|data:|ftp:|www\.|\/\/)/iu.test(v));

export const chaveSpec = textoEditorial(60).refine((v) => !["__proto__", "prototype", "constructor"].includes(v));
export const specs = z.record(chaveSpec, textoEditorial(200)).refine((v) => Object.keys(v).length <= 40);
const disponibilidade = z.enum(["unknown", "in_stock", "out_of_stock"]);
export const parcelasExplicitas = z.strictObject({ max: z.number().int().min(2).max(120), installmentCents: inteiroPositivo });

export const fatosImportacaoV1 = z.strictObject({
  titulo: textoEditorial(160).optional(),
  descricao: textoEditorial(1000).optional(),
  specs: specs.optional(),
  sku: textoEditorial(200).optional(),
  oferta: z.strictObject({
    preco: z.strictObject({ moeda: z.literal("BRL"), centavos: inteiroPositivo }).optional(),
    disponibilidade,
    vendedor: textoEditorial(200).optional(),
    condicao: z.enum(["pix", "boleto", "dinheiro", "a-vista"]).optional(),
    parcelas: parcelasExplicitas.optional(),
  }).optional(),
});

export const idEvidencia = z.string().regex(/^e[1-9]\d?$/);
export const evidenciaEditorial = z.discriminatedUnion("campo", [
  z.strictObject({ id: idEvidencia, campo: z.literal("titulo"), texto: textoEditorial(160) }),
  z.strictObject({ id: idEvidencia, campo: z.literal("descricao"), texto: textoEditorial(1000) }),
  z.strictObject({ id: idEvidencia, campo: z.literal("spec"), chave: chaveSpec, texto: textoEditorial(200) }),
]);
export const evidenciasEditoriais = z.array(evidenciaEditorial).max(42)
  .refine((itens) => new Set(itens.map(({ id }) => id)).size === itens.length);

export const extracaoV1 = z.strictObject({ fatos: fatosImportacaoV1, evidencias: evidenciasEditoriais });
