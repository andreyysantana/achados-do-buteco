import { z } from "zod";
import { inteiroPositivo, texto, urlHttps } from "../contratos";

const fonte = z.strictObject({
  fonteRef: texto(200), referencia: urlHttps, cobertura: texto(), condicao: texto(200),
  permiteArmazenar: z.boolean(), permiteExibir: z.boolean(),
  frequenciaHoras: inteiroPositivo.max(87600), prazoHoras: inteiroPositivo.max(87600),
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
