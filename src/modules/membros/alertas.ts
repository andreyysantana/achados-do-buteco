import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Transacao } from "../../db";
import { offers, priceAlerts, priceObservations, products, productVariants, stores } from "../../db/schema";
import { falha, inteiroPositivo, iso, offset, tamanhoPagina, uuid } from "../contratos";
import { fonteComparavel } from "../precos/politica";
import { aVista, horaMs } from "../precos/veredito";

export const entradaNovoAlerta = z.strictObject({ varianteId: uuid, alvoCentavos: inteiroPositivo });
export const entradaAlerta = z.strictObject({ alertaId: uuid });
export const entradaEditarAlerta = entradaAlerta.extend({ alvoCentavos: inteiroPositivo });
export type NovoAlertaPreco = z.input<typeof entradaNovoAlerta>;
export type EditarAlertaPreco = z.input<typeof entradaEditarAlerta>;
export type IdAlertaPreco = z.input<typeof entradaAlerta>;
export type AlertaPreco = ReturnType<typeof publicarAlerta>;
export type ListaAlertasPreco = Awaited<ReturnType<typeof alertasDaConta>>;
const ativo = sql`status = 'active'`;
const agora = sql`clock_timestamp()`;

function publicarAlerta(alerta: typeof priceAlerts.$inferSelect) {
  return { id: alerta.id, varianteId: alerta.variantId, alvoCentavos: alerta.targetCents, estado: alerta.status,
    criadoEm: iso(alerta.createdAt), disparadoEm: iso(alerta.triggeredAt), lidoEm: iso(alerta.readAt), canceladoEm: iso(alerta.cancelledAt) };
}

async function variantePublicada(tx: Transacao, id: string) {
  const [row] = await tx.select({ id: productVariants.id }).from(productVariants).innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(eq(productVariants.id, id), eq(products.status, "published"))).for("share");
  if (!row) falha("NAO_ENCONTRADO");
}

export async function gravarAlerta(tx: Transacao, usuario: string, a: z.output<typeof entradaNovoAlerta>) {
  await variantePublicada(tx, a.varianteId);
  const chave = and(eq(priceAlerts.userId, usuario), eq(priceAlerts.variantId, a.varianteId), eq(priceAlerts.status, "active"));
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const [novo] = await tx.insert(priceAlerts).values({ userId: usuario, variantId: a.varianteId, targetCents: a.alvoCentavos })
      .onConflictDoNothing({ target: [priceAlerts.userId, priceAlerts.variantId], where: ativo }).returning();
    if (novo) return publicarAlerta(novo);
    const [existente] = await tx.select().from(priceAlerts).where(chave).for("update");
    if (existente) {
      if (existente.targetCents !== a.alvoCentavos) falha("CONFLITO");
      return publicarAlerta(existente);
    }
  }
  falha("CONFLITO");
}

export async function alterarAlerta(tx: Transacao, usuario: string, id: string, acao: "cancelar" | "ler" | { alvoCentavos: number }) {
  const dono = and(eq(priceAlerts.id, id), eq(priceAlerts.userId, usuario));
  const [ref] = await tx.select({ varianteId: priceAlerts.variantId }).from(priceAlerts).where(dono);
  if (!ref) falha("NAO_ENCONTRADO");
  await variantePublicada(tx, ref.varianteId);
  const [atual] = await tx.select().from(priceAlerts).where(dono).for("update");
  if (!atual) falha("NAO_ENCONTRADO");
  if (acao === "ler" && atual.status === "triggered" && atual.readAt || acao === "cancelar" && atual.status === "cancelled") return publicarAlerta(atual);
  if (atual.status !== (acao === "ler" ? "triggered" : "active")) falha("CONFLITO");
  const dados = acao === "ler" ? { readAt: agora } : acao === "cancelar" ? { status: "cancelled" as const, cancelledAt: agora } : { targetCents: acao.alvoCentavos };
  const [novo] = await tx.update(priceAlerts).set({ ...dados, updatedAt: agora }).where(dono).returning();
  return publicarAlerta(novo);
}

/** Usado pelo coletor somente após inserir uma observação nova e elegível, na mesma transação. */
export async function dispararAlertas(tx: Transacao, ponto: Pick<typeof priceObservations.$inferSelect, "id" | "observedAt" | "amountCents">, varianteId: string) {
  await tx.update(priceAlerts).set({ status: "triggered", triggeredObservationId: ponto.id, triggeredAt: agora, updatedAt: agora })
    .where(and(eq(priceAlerts.variantId, varianteId), eq(priceAlerts.status, "active"), lt(priceAlerts.createdAt, ponto.observedAt),
      sql`${priceAlerts.targetCents} >= ${ponto.amountCents}`));
}

export async function alertasDaConta(tx: Transacao, usuario: string, pagina: number, data = new Date()) {
  const rows = await tx.select({ alerta: priceAlerts, produto: { status: products.status, slug: products.slug, title: products.title } })
    .from(priceAlerts).innerJoin(productVariants, eq(productVariants.id, priceAlerts.variantId)).innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(priceAlerts.userId, usuario)).orderBy(desc(priceAlerts.createdAt), desc(priceAlerts.id)).limit(tamanhoPagina + 1).offset(offset(pagina));
  const ids = rows.slice(0, tamanhoPagina).flatMap(({ alerta }) => alerta.triggeredObservationId ? [alerta.triggeredObservationId] : []);
  const pontos = ids.length ? await tx.select({ ponto: priceObservations, oferta: offers, loja: stores }).from(priceObservations)
    .innerJoin(offers, eq(offers.id, priceObservations.offerId)).innerJoin(stores, eq(stores.id, offers.storeId)).where(inArray(priceObservations.id, ids)) : [];
  const porId = new Map(pontos.map((row) => [row.ponto.id, row]));
  return { pagina, temMais: rows.length > tamanhoPagina, itens: rows.slice(0, tamanhoPagina).map(({ alerta, produto }) => {
    const contexto = alerta.triggeredObservationId && porId.get(alerta.triggeredObservationId);
    const exposto = produto.status === "published";
    let notificacao: { estado: "disponivel"; precoCentavos: number; url: string } | { estado: "indisponivel" } | null = null;
    if (alerta.status === "triggered") {
      notificacao = { estado: "indisponivel" };
      if (exposto && contexto && contexto.oferta.variantId === alerta.variantId && contexto.oferta.status === "active" && contexto.loja.isActive) {
        const fonte = fonteComparavel(contexto.loja.pricePolicy);
        const p = contexto.ponto;
        if (fonte && fonte.fonteRef === p.sourceReference && fonte.condicao === p.conditions && aVista(fonte.condicao) &&
          p.currency === "BRL" && p.availability === "in_stock" && +p.observedAt <= +data && +data - +p.observedAt <= fonte.prazoHoras * horaMs) {
          notificacao = { estado: "disponivel", precoCentavos: p.amountCents, url: `/produtos/${produto.slug}` };
        }
      }
    }
    return { ...publicarAlerta(alerta), produtoTitulo: exposto ? produto.title : null, notificacao };
  }) };
}
