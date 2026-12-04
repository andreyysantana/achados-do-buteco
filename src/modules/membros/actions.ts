"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { favorites, offerReports, offers, productSuggestions, products } from "../../db/schema";
import { falha, paginaValida, resultado, texto, urlHttps, uuid, validar } from "../contratos";
import { exigirMembro, validarOrigemMutacao } from "../identidade";
import { avisoPendente } from "../moderacao/revisao";
import { contextoOferta } from "../ofertas";
import { ofertaVisivel } from "../precos";
import { limitar } from "../seguranca/rate-limit";
import { alertasDaConta, alterarAlerta, entradaAlerta, entradaEditarAlerta, entradaNovoAlerta, gravarAlerta } from "./alertas";

const favorito = z.strictObject({ produtoId: uuid, salvo: z.boolean() });
const sugestao = z.strictObject({ descricao: texto(), url: urlHttps.optional() });
const aviso = z.strictObject({ ofertaId: uuid, motivo: texto() });
const filtroAlertas = z.strictObject({ pagina: paginaValida });

export async function criarAlertaPreco(input: z.input<typeof entradaNovoAlerta>) {
  return resultado(async () => {
    await validarOrigemMutacao();
    const { id } = await exigirMembro();
    limitar.mutarAlerta(id);
    const args = validar(entradaNovoAlerta, input);
    return db.transaction((tx) => gravarAlerta(tx, id, args));
  });
}

async function mutarAlerta(input: unknown, acao: "editar" | "cancelar" | "ler") {
  return resultado(async () => {
    await validarOrigemMutacao();
    const { id } = await exigirMembro();
    limitar.mutarAlerta(id);
    if (acao === "editar") {
      const { alertaId, alvoCentavos } = validar(entradaEditarAlerta, input);
      return db.transaction((tx) => alterarAlerta(tx, id, alertaId, { alvoCentavos }));
    }
    const { alertaId } = validar(entradaAlerta, input);
    return db.transaction((tx) => alterarAlerta(tx, id, alertaId, acao));
  });
}

export async function editarAlertaPreco(input: z.input<typeof entradaEditarAlerta>) { return mutarAlerta(input, "editar"); }
export async function cancelarAlertaPreco(input: z.input<typeof entradaAlerta>) { return mutarAlerta(input, "cancelar"); }
export async function marcarAlertaPrecoLido(input: z.input<typeof entradaAlerta>) { return mutarAlerta(input, "ler"); }
export async function listarAlertasPreco(input: z.input<typeof filtroAlertas> = {}) {
  return resultado(async () => {
    await validarOrigemMutacao();
    const { id } = await exigirMembro();
    limitar.listarAlertas(id);
    const { pagina } = validar(filtroAlertas, input);
    return db.transaction((tx) => alertasDaConta(tx, id, pagina), { accessMode: "read only", isolationLevel: "repeatable read" });
  });
}

export async function definirFavorito(input: z.input<typeof favorito>) {
  return resultado(async () => {
    await validarOrigemMutacao();
    const usuario = await exigirMembro();
    const args = validar(favorito, input);
    return db.transaction(async (tx) => {
      const [produto] = await tx.select({ id: products.id }).from(products).where(and(eq(products.id, args.produtoId), eq(products.status, "published"))).for("share");
      if (!produto) falha("NAO_ENCONTRADO");
      if (args.salvo) await tx.insert(favorites).values({ userId: usuario.id, productId: produto.id }).onConflictDoNothing({ target: [favorites.userId, favorites.productId] });
      else await tx.delete(favorites).where(and(eq(favorites.userId, usuario.id), eq(favorites.productId, produto.id)));
      return args;
    });
  });
}

export async function sugerirProduto(input: z.input<typeof sugestao>) {
  return resultado(async () => {
    await validarOrigemMutacao();
    const usuario = await exigirMembro();
    limitar.sugerir(usuario.id);
    const args = validar(sugestao, input);
    const [item] = await db.insert(productSuggestions).values({ authorId: usuario.id, description: args.descricao, suggestedUrl: args.url }).returning({ id: productSuggestions.id });
    return { id: item.id, estado: "pendente" as const };
  });
}

export async function avisarOfertaEncerrada(input: z.input<typeof aviso>) {
  return resultado(async () => {
    await validarOrigemMutacao();
    const usuario = await exigirMembro();
    limitar.avisar(usuario.id);
    const args = validar(aviso, input);
    return db.transaction(async (tx) => {
      const [oferta] = await tx.select().from(offers).where(eq(offers.id, args.ofertaId)).for("share");
      const contexto = oferta && await contextoOferta(tx, args.ofertaId);
      if (!contexto || oferta.status === "draft") falha("NAO_ENCONTRADO");
      const [produto] = await tx.select({ status: products.status }).from(products).where(eq(products.id, contexto.produto.id)).for("share");
      if (produto?.status !== "published") falha("NAO_ENCONTRADO");
      if (oferta.status !== "active" && oferta.status !== "under_review") {
        if (!await ofertaVisivel(tx, contexto, new Date())) falha("NAO_ENCONTRADO");
        falha("REGRA_INVALIDA");
      }
      const [item] = await tx.insert(offerReports).values({ authorId: usuario.id, offerId: oferta.id, reason: args.motivo })
        .onConflictDoUpdate({ target: [offerReports.authorId, offerReports.offerId], targetWhere: avisoPendente,
          set: { reason: sql`${offerReports.reason}` } }).returning({ id: offerReports.id });
      return { id: item.id, estado: "pendente" as const };
    });
  });
}
