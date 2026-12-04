import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Transacao } from "../../db";
import { categories, importJobs, moderationEvents, productVariants, stores } from "../../db/schema";
import { editarProduto, gravarProduto, recomendacaoPendente } from "../catalogo/comandos";
import { erroContrato, falha, urlHttps, uuid, validar } from "../contratos";
import { SaidaIaInvalida, sugerirEditorial } from "../ia/cliente";
import { candidatoImportacaoV1, validarSugestaoComEvidencias } from "../ia/contratos";
import { editarOferta, gravarOferta } from "../ofertas/comandos";
import { destinoPermitido } from "../ofertas/regras";
import { extracaoV1 } from "./contratos";
import { coletarExtracao, normalizarUrlColeta, type PoliticaColeta } from ".";
import { perfilImportacao } from "./perfis";
import { projetarRascunho, slugificar } from "./projecao";

export const entradaImportacao = z.strictObject({ url: urlHttps, lojaId: uuid });

const agora = sql`clock_timestamp()`;
const expira = sql`clock_timestamp() + interval '2 minutes'`;
const aberto = sql`status in ('queued', 'running', 'needs_review')`;
type Loja = typeof stores.$inferSelect;
type Executor = typeof db | Transacao;

const auditar = (tx: Executor, ator: string, id: string, action: string, reason: string) =>
  tx.insert(moderationEvents).values({ authorId: ator, entityType: "importacao", entityId: id, action, reason });

function politicaDaLoja(loja: Loja) {
  const perfil = perfilImportacao(loja.id);
  if (!loja.isActive || !perfil) falha("REGRA_INVALIDA");
  const politica: PoliticaColeta = { isActive: loja.isActive, allowedHosts: loja.urlRules?.allowedHosts, perfil };
  return { perfil, politica };
}

async function iniciar(lojaId: string, url: string, ator: string, token: string, retencaoDias: number) {
  return db.transaction(async (tx) => {
    const [novo] = await tx.insert(importJobs).values({ storeId: lojaId, requestedBy: ator, canonicalUrl: url,
      status: "running", attempts: 1, leaseToken: token, leaseExpiresAt: expira, retentionDays: retencaoDias })
      .onConflictDoNothing({ target: [importJobs.storeId, importJobs.canonicalUrl], where: aberto }).returning({ id: importJobs.id });
    if (novo) {
      await auditar(tx, ator, novo.id, "importar:iniciado", "COLETA_INICIADA");
      return { id: novo.id, executar: true } as const;
    }
    const [existente] = await tx.select({ id: importJobs.id, status: importJobs.status, attempts: importJobs.attempts,
      expirado: sql<boolean>`${importJobs.leaseExpiresAt} <= clock_timestamp()` }).from(importJobs)
      .where(and(eq(importJobs.storeId, lojaId), eq(importJobs.canonicalUrl, url), aberto)).for("update");
    if (!existente) falha("CONFLITO");
    if (existente.status === "running" && existente.expirado) {
      if (existente.attempts >= 3) {
        await tx.update(importJobs).set({ status: "failed", leaseToken: null, leaseExpiresAt: null,
          errorCode: "LEASE_EXPIRADO", finishedAt: agora, updatedAt: agora }).where(eq(importJobs.id, existente.id));
        await auditar(tx, ator, existente.id, "importar:falha", "LEASE_EXPIRADO");
        return { id: existente.id, executar: false, estado: "failed" } as const;
      }
      await tx.update(importJobs).set({ attempts: existente.attempts + 1, leaseToken: token, leaseExpiresAt: expira,
        requestedBy: ator, updatedAt: agora, retentionDays: sql`least(${importJobs.retentionDays}, ${retencaoDias})` }).where(eq(importJobs.id, existente.id));
      await auditar(tx, ator, existente.id, "importar:iniciado", "LEASE_RECUPERADO");
      return { id: existente.id, executar: true } as const;
    }
    return { id: existente.id, executar: false, estado: existente.status } as const;
  });
}

const leaseValido = (id: string, token: string) => and(eq(importJobs.id, id), eq(importJobs.status, "running"),
  eq(importJobs.leaseToken, token), gt(importJobs.leaseExpiresAt, agora));

function resultadoJob(jobId: string, estado: "queued" | "running" | "needs_review", reutilizado: boolean) {
  // Nesta orquestração síncrona, job e rascunho compartilham o UUID, em tabelas distintas.
  // product_id e offer_id ficam SQL NULL até uma futura decisão applied, como exige o schema.
  return { jobId, estado, reutilizado, productId: estado === "needs_review" ? jobId : null };
}

export async function importarRascunho(args: z.output<typeof entradaImportacao>, ator: string) {
  const [loja] = await db.select().from(stores).where(eq(stores.id, args.lojaId));
  if (!loja) falha("NAO_ENCONTRADO");
  const token = randomUUID();
  const { perfil, politica, url } = await (async () => {
    try {
      const { perfil, politica } = politicaDaLoja(loja);
      return { perfil, politica, url: normalizarUrlColeta(args.url, politica) };
    } catch (e) {
      if (erroContrato(e).code === "REGRA_INVALIDA") await auditar(db, ator, token, "importar:falha", "REGRA_INVALIDA");
      throw e;
    }
  })();
  const job = await iniciar(loja.id, url, ator, token, perfil.retencaoDias);
  if (!job.executar) {
    if (job.estado === "failed") falha("INDISPONIVEL");
    if (job.estado === "applied" || job.estado === "rejected") falha("CONFLITO");
    return resultadoJob(job.id, job.estado, true);
  }

  try {
    const { urlFinal, extracao } = await coletarExtracao(url, politica);
    const extraido = extracaoV1.parse(extracao);
    const titulo = extraido.fatos.titulo;
    if (!titulo) falha("REGRA_INVALIDA");
    let sugestao = null;
    let codigoIa: string | undefined;
    try { sugestao = validarSugestaoComEvidencias(await sugerirEditorial(extraido), extraido); }
    catch (e) { codigoIa = e instanceof SaidaIaInvalida || e instanceof z.ZodError ? "IA_SAIDA_INVALIDA" : "IA_INDISPONIVEL"; }
    const candidato = candidatoImportacaoV1.parse({ schemaVersion: 1, ...extraido, sugestao });

    await db.transaction(async (tx) => {
      const [atual] = await tx.select().from(stores).where(eq(stores.id, loja.id)).for("share");
      if (!atual) falha("REGRA_INVALIDA");
      const vigencia = politicaDaLoja(atual);
      if (JSON.stringify(vigencia.perfil) !== JSON.stringify(perfil) ||
        JSON.stringify(atual.urlRules?.allowedHosts) !== JSON.stringify(loja.urlRules?.allowedHosts) ||
        normalizarUrlColeta(url, vigencia.politica) !== url || normalizarUrlColeta(urlFinal, vigencia.politica) !== urlFinal) falha("REGRA_INVALIDA");
      const [categoria] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.slug, perfil.categoriaSlug));
      if (!categoria) falha("REGRA_INVALIDA");
      const [mudou] = await tx.update(importJobs).set({ status: "needs_review", candidate: candidato,
        leaseToken: null, leaseExpiresAt: null, updatedAt: agora }).where(leaseValido(job.id, token)).returning({ id: importJobs.id });
      if (!mudou) falha("CONFLITO");

      const { sku, oferta } = candidato.fatos;
      const produto = await gravarProduto(tx, validar(editarProduto, {
        categoriaId: categoria.id, titulo, slug: `${slugificar(titulo).slice(0, 82).replace(/-$/, "") || "importado"}-${job.id}`,
        recomendacao: recomendacaoPendente, estado: "rascunho", variantes: [{ nome: sku && sku.length <= 160 ? sku : "Variante a confirmar", atributos: sku ? { sku } : {} }],
        ...projetarRascunho(candidato),
      }), { id: job.id });

      const anuncio = perfil.anuncios.find((item) => item.urlColeta === url && item.urlColeta === urlFinal);
      if (anuncio && sku === anuncio.sku && oferta && oferta.vendedor === anuncio.vendedor &&
        destinoPermitido(anuncio.urlAfiliada, vigencia.politica.allowedHosts)) {
        const [variante] = await tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, produto.id));
        if (!variante) falha("CONFLITO");
        await gravarOferta(tx, validar(editarOferta, { varianteId: variante.id, lojaId: loja.id, anuncioRef: anuncio.anuncioRef,
          vendedorRef: oferta.vendedor, urlAfiliada: anuncio.urlAfiliada, rotuloAfiliado: anuncio.rotuloAfiliado }));
      }
      if (codigoIa) await auditar(tx, ator, job.id, "ia:rejeitada", codigoIa);
      await auditar(tx, ator, job.id, "importar:sucesso", "RASCUNHO_V1");
    });
    return resultadoJob(job.id, "needs_review", false);
  } catch (e) {
    const codigo = erroContrato(e).code;
    await db.transaction(async (tx) => {
      const [mudou] = await tx.update(importJobs).set({ status: "failed", errorCode: codigo,
        leaseToken: null, leaseExpiresAt: null, finishedAt: agora, updatedAt: agora })
        .where(leaseValido(job.id, token))
        .returning({ id: importJobs.id });
      if (mudou) await auditar(tx, ator, job.id, "importar:falha", codigo);
    });
    falha(codigo);
  }
}
