import "server-only";
import { and, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { importJobs, moderationEvents } from "../../db/schema";
import { perfisImportacao } from "./perfis";

const lote = 500;
const terminal = sql`${importJobs.status} in ('failed', 'applied', 'rejected')`;
const relogio = sql`transaction_timestamp()`;
const urlRedigida = sql`'expirado:' || ${importJobs.id}::text`;

export async function limparImportacoes() {
  const perfis = perfisImportacao();
  const limites = JSON.stringify(Object.fromEntries(Object.entries(perfis ?? {}).map(([id, perfil]) => [id, perfil.retencaoDias])));
  // Configuração explícita que remove a loja revoga a retenção. Se a variável
  // não foi fornecida, os limites persistidos continuam valendo.
  const padrao = perfis === undefined ? 30 : 0;
  const prazo = sql`make_interval(days => least(${importJobs.retentionDays}, coalesce((${limites}::jsonb ->> ${importJobs.storeId}::text)::int, ${padrao})))`;
  return db.transaction(async (tx) => {
    const ids = (where: ReturnType<typeof and>) => tx.select({ id: importJobs.id }).from(importJobs).where(where)
      .orderBy(importJobs.createdAt, importJobs.id).limit(lote).for("update", { skipLocked: true });
    const removidos = await tx.delete(importJobs).where(inArray(importJobs.id, ids(and(terminal,
      sql`${importJobs.finishedAt} <= ${relogio} - ${prazo}`)))).returning({ id: importJobs.id });
    const expirados = await tx.update(importJobs).set({
      status: sql`case when ${importJobs.status} = 'needs_review' then 'rejected'::import_job_status else 'failed'::import_job_status end`,
      errorCode: sql`case when ${importJobs.status} = 'needs_review' then null else 'RETENCAO_EXPIRADA' end`,
      candidate: null, canonicalUrl: urlRedigida, leaseToken: null, leaseExpiresAt: null, finishedAt: relogio, updatedAt: relogio,
    }).where(inArray(importJobs.id, ids(and(sql`not (${terminal})`, sql`${importJobs.createdAt} <= ${relogio} - ${prazo}`,
      sql`(${importJobs.leaseExpiresAt} is null or ${importJobs.leaseExpiresAt} <= ${relogio})`)))).returning({ id: importJobs.id });
    if (expirados.length) await tx.insert(moderationEvents).values(expirados.map(({ id }) => ({ entityType: "importacao", entityId: id,
      action: "importar:expirado", reason: "RETENCAO_EXPIRADA" })));
    const redigidos = await tx.update(importJobs).set({ candidate: null, canonicalUrl: urlRedigida, updatedAt: relogio })
      .where(inArray(importJobs.id, ids(and(terminal, sql`${importJobs.createdAt} <= ${relogio} - ${prazo}`,
        sql`(${importJobs.candidate} is not null or ${importJobs.canonicalUrl} <> ${urlRedigida})`)))).returning({ id: importJobs.id });
    return { removidos: removidos.length, expirados: expirados.length, redigidos: redigidos.length };
  });
}
