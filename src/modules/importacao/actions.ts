"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { falha, resultado, validar } from "../contratos";
import { lerConfigImportacao } from "../ia/config";
import { exigirModerador, validarOrigemMutacao } from "../identidade";
import { limitar } from "../seguranca/rate-limit";
import { entradaImportacao, importarRascunho } from "./comandos";

export async function importarPorUrl(input: { url: string; lojaId: string }) {
  return resultado(async () => {
    await validarOrigemMutacao();
    const origem = (await headers()).get("sec-fetch-site");
    if (origem !== null && origem !== "same-origin") falha("SEM_PERMISSAO");
    const ator = await exigirModerador();
    limitar.importar(ator.id);
    if (!lerConfigImportacao().habilitada) falha("INDISPONIVEL");
    const data = await importarRascunho(validar(entradaImportacao, input), ator.id);
    if (data.productId && !data.reutilizado) revalidatePath("/admin/produtos");
    return data;
  });
}
