import { z } from "zod";
import { inteiroPositivo, texto, urlHttps } from "../contratos";

const coleta = z.strictObject({
  hosts: z.array(z.string().max(253).regex(/^[a-z\d-]+(?:\.[a-z\d-]+)+$/i)).min(1).max(20),
  // O marcador ocupa um segmento inteiro do caminho, nunca host, porta ou query.
  urlTemplate: z.string().max(2048).refine((v) => /^https:\/\/[^/?#{}]+\/(?:[^?#{}]*\/)?\{listing_id\}(?=\/|\?|$)[^#{}]*$/i.test(v) &&
    urlHttps.safeParse(v.replace("{listing_id}", "anuncio")).success),
});

const fonte = z.strictObject({
  fonteRef: texto(200), referencia: urlHttps, cobertura: texto(), condicao: texto(200),
  permiteArmazenar: z.boolean(), permiteExibir: z.boolean(),
  frequenciaHoras: inteiroPositivo.max(87600), prazoHoras: inteiroPositivo.max(87600),
  coleta: coleta.optional(),
});
export const politicaPreco = z.strictObject({ fonteReferencia: texto(200), fontes: z.array(fonte) })
  .refine(({ fontes }) => new Set(fontes.map((item) => item.fonteRef)).size === fontes.length);
export type FontePreco = z.output<typeof fonte>;
export function fontesDePreco(value: unknown) {
  const parsed = politicaPreco.safeParse(value);
  return parsed.success ? parsed.data : null;
}
export function fonteComparavel(value: unknown) {
  const policy = fontesDePreco(value);
  return policy?.fontes.find((item) => item.fonteRef === policy.fonteReferencia && item.permiteArmazenar && item.permiteExibir) ?? null;
}
