import { and, eq, gte, inArray, lte, or } from "drizzle-orm";
import type { Banco } from "../../db";
import { priceObservations } from "../../db/schema";
import { iso } from "../contratos";
import { ofertaPublica, podeComprar, type ContextoOferta } from "../ofertas";
import { fonteComparavel } from "./politica";
import { inicioJanela } from "./serie";
import { aVista, horaMs, montarVeredito, semVeredito } from "./veredito";

type Fonte = NonNullable<ReturnType<typeof fonteComparavel>>;
function filtros(fontes: Map<string, Fonte>) {
  const grupos = new Map<string, { fonte: Fonte; ids: string[] }>();
  for (const [id, fonte] of fontes) {
    const chave = JSON.stringify([fonte.fonteRef, fonte.condicao]);
    const grupo = grupos.get(chave);
    if (grupo) grupo.ids.push(id); else grupos.set(chave, { fonte, ids: [id] });
  }
  return or(...[...grupos.values()].map(({ fonte, ids }) => and(inArray(priceObservations.offerId, ids),
    eq(priceObservations.sourceReference, fonte.fonteRef), eq(priceObservations.conditions, fonte.condicao))));
}

export async function projetarOfertas(banco: Banco, contextos: ContextoOferta[], agora: Date, periodo: 30 | 90 = 30, detalhar = true) {
  const ativas = new Map<string, Fonte>();
  const encerradas = new Map<string, Fonte>();
  const fontes = new Map<string, Fonte | null>();
  for (const ctx of contextos) {
    if (ctx.produto.status !== "published" || ctx.oferta.status === "draft") continue;
    const { oferta, loja } = ctx;
    if (!fontes.has(loja.id)) fontes.set(loja.id, fonteComparavel(loja.pricePolicy));
    const fonte = fontes.get(loja.id);
    if (!fonte) continue;
    if (oferta.status === "ended") encerradas.set(oferta.id, fonte);
    else if (podeComprar(ctx) && oferta.availability === "in_stock" && oferta.lastCheckedAt) ativas.set(oferta.id, fonte);
  }
  const pontos = ativas.size ? await banco.select().from(priceObservations).where(and(filtros(ativas), eq(priceObservations.currency, "BRL"),
    eq(priceObservations.availability, "in_stock"), gte(priceObservations.observedAt, inicioJanela(agora, detalhar ? 90 : 30)),
    lte(priceObservations.observedAt, agora))) : [];
  const fimVisivel = encerradas.size ? await banco.selectDistinct({ id: priceObservations.offerId }).from(priceObservations)
    .where(and(filtros(encerradas), eq(priceObservations.currency, "BRL"), lte(priceObservations.observedAt, agora))) : [];
  const idsEncerradas = new Set(fimVisivel.map(({ id }) => id));
  const porOferta = Map.groupBy(pontos, (p) => p.offerId);

  return contextos.flatMap((ctx) => {
    const { oferta, loja, variante, produto } = ctx;
    if (produto.status !== "published" || oferta.status === "draft" || (oferta.status === "ended" && !idsEncerradas.has(oferta.id))) return [];
    const fonte = fontes.get(loja.id);
    const compra = podeComprar(ctx);
    const veredito30 = ativas.has(oferta.id) && fonte && oferta.lastCheckedAt ?
      montarVeredito(oferta.lastCheckedAt, fonte, porOferta.get(oferta.id) ?? [], agora, 30) : semVeredito;
    const veredito90 = detalhar && ativas.has(oferta.id) && fonte && oferta.lastCheckedAt ?
      montarVeredito(oferta.lastCheckedAt, fonte, porOferta.get(oferta.id) ?? [], agora, 90) : semVeredito;
    const recente = compra && fonte && oferta.lastCheckedAt && +oferta.lastCheckedAt <= +agora && +agora - +oferta.lastCheckedAt <= fonte.prazoHoras * horaMs;
    const availability = recente ? oferta.availability : "unknown";
    const cupom = compra && availability !== "out_of_stock" && oferta.couponCode && (!oferta.couponExpiresAt || oferta.couponExpiresAt > agora);
    const parcelas = veredito30.precoAtualCentavos !== null && oferta.installmentsMax && oferta.installmentCents
      ? { max: oferta.installmentsMax, installmentCents: oferta.installmentCents } : null;
    const publica = ofertaPublica(ctx);
    return [{ ...publica, urlSaida: availability === "out_of_stock" ? null : publica.urlSaida,
      produtoId: produto.id, varianteNome: variante.name, availability, lastCheckedAt: recente ? iso(oferta.lastCheckedAt) : null,
      precoAtualCentavos: veredito30.precoAtualCentavos, observadoEm: veredito30.observadoEm,
      condicao: veredito30.precoAtualCentavos !== null ? fonte?.condicao ?? null : null,
      couponCode: cupom ? oferta.couponCode : null, couponNote: cupom ? oferta.couponNote : null,
      couponExpiresAt: cupom ? iso(oferta.couponExpiresAt) : null, installments: parcelas,
      veredito: periodo === 90 ? veredito90 : veredito30, vereditos: { 30: veredito30, 90: veredito90 } }];
  });
}

export type OfertaVitrine = Awaited<ReturnType<typeof projetarOfertas>>[number];

export function ordenarCompra(itens: OfertaVitrine[]) {
  const comparavel = (o: OfertaVitrine) => o.urlSaida && o.condicao && aVista(o.condicao) ? o.precoAtualCentavos : null;
  return itens.filter((o) => o.urlSaida).sort((a, b) => {
    const pa = comparavel(a), pb = comparavel(b);
    if (pa !== null && pb !== null) return pa - pb || (b.observadoEm ?? "").localeCompare(a.observadoEm ?? "") ||
      a.loja.nome.localeCompare(b.loja.nome, "pt-BR") || a.id.localeCompare(b.id);
    if (pa !== pb) return pa === null ? 1 : -1;
    return a.loja.nome.localeCompare(b.loja.nome, "pt-BR") || a.id.localeCompare(b.id);
  });
}
