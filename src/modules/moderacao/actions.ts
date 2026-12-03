"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { db, type Transacao } from "../../db";
import { moderationEvents } from "../../db/schema";
import { editarProduto, gravarProduto } from "../catalogo/comandos";
import { resultado, validar } from "../contratos";
import { editarGuia, gravarGuia } from "../guias/comandos";
import { exigirModerador, validarOrigemMutacao } from "../identidade";
import { aplicarTransicao, editarOferta, gravarOferta, transicaoOferta } from "../ofertas/comandos";
import { entradaRegistroPreco, gravarPreco } from "../precos/comandos";
import { decidir, gravarDecisao } from "./revisao";
import { conferirIdentidade } from "./validacao";

type Evento = Pick<typeof moderationEvents.$inferInsert, "entityType" | "entityId" | "action" | "reason">;
function executar<S extends z.ZodType, T>(schema: S, entrada: z.input<S>, executarTx: (tx: Transacao, args: z.output<S>, ator: string) => Promise<{ data: T; eventos: Evento[] }>, publico = true) {
  return resultado(async () => {
    await validarOrigemMutacao();
    const usuario = await exigirModerador();
    const args = validar(schema, entrada);
    const res = await db.transaction(async (tx) => {
      const { data, eventos } = await executarTx(tx, args, usuario.id);
      if (eventos.length) await tx.insert(moderationEvents).values(eventos.map((evento) => ({ ...evento, authorId: usuario.id })));
      return data;
    });
    if (publico) {
      revalidatePath("/");
      revalidatePath("/produtos");
      revalidatePath("/produtos/[slug]", "page");
      revalidatePath("/guias");
      revalidatePath("/guias/[slug]", "page");
    }
    return res;
  });
}
const evento = (entityType: string, entityId: string, action: string, reason?: string): Evento[] => [{ entityType, entityId, action, reason }];

export async function salvarProduto(input: z.input<typeof editarProduto>) {
  return executar(editarProduto, input, async (tx, args) => {
    conferirIdentidade(args);
    const data = await gravarProduto(tx, args);
    return { data, eventos: evento("produto", data.id, "salvar") };
  });
}
export async function salvarOferta(input: z.input<typeof editarOferta>) {
  return executar(editarOferta, input, async (tx, args) => {
    conferirIdentidade(args);
    const data = await gravarOferta(tx, args);
    return { data, eventos: evento("oferta", data.id, "salvar") };
  });
}
export async function transicionarOferta(input: z.input<typeof transicaoOferta>) {
  return executar(transicaoOferta, input, async (tx, args) => {
    const data = await aplicarTransicao(tx, args);
    return { data, eventos: evento("oferta", data.id, `transicionar:${data.estado}`, args.motivo) };
  });
}
export async function registrarPreco(input: z.input<typeof entradaRegistroPreco>) {
  return executar(entradaRegistroPreco, input, async (tx, args) => {
    const data = await gravarPreco(tx, args);
    return { data, eventos: data.criado ? evento("preco", data.id, "registrar") : [] };
  });
}
export async function salvarGuia(input: z.input<typeof editarGuia>) {
  return executar(editarGuia, input, async (tx, args) => {
    conferirIdentidade(args);
    const data = await gravarGuia(tx, args);
    return { data, eventos: evento("guia", data.id, "salvar") };
  });
}
export async function decidirRevisao(input: z.input<typeof decidir>) {
  return executar(decidir, input, async (tx, args, ator) => {
    const data = await gravarDecisao(tx, args, ator);
    return { data, eventos: data.ids.flatMap((id) => evento(args.tipo, id, `revisar:${data.estado}`, args.motivo)) };
  }, false);
}
