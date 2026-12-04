import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const dsn = process.env.IMPORTACAO_TEST_DATABASE_URL;
describe.skipIf(!dsn)("controles Fase 5 no PostgreSQL descartável", () => {
  afterAll(async () => { await (await import("@/db")).pool.end(); vi.unstubAllEnvs(); });

  it("serializa orçamento, bloqueia falhas e admite uma única sonda de recuperação", async () => {
    vi.stubEnv("DATABASE_URL", dsn);
    const { db, schema } = await import("@/db");
    const { reservarIa, concluirIa } = await import("@/modules/ia/controle");
    const limites = { maxReqHora: 100, maxReqDia: 100, maxUnidadesHora: 300 };
    try {
      const chamadas = await Promise.allSettled(Array.from({ length: 6 }, () => reservarIa(limites, 100)));
      const aceitas = chamadas.flatMap((item) => item.status === "fulfilled" ? [item.value] : []);
      expect(aceitas).toHaveLength(3);
      await expect(reservarIa({ ...limites, maxReqHora: 3, maxUnidadesHora: 1000 }, 1)).rejects.toThrow("INDISPONIVEL");
      await expect(reservarIa({ ...limites, maxReqDia: 3, maxUnidadesHora: 1000 }, 1)).rejects.toThrow("INDISPONIVEL");
      for (const reserva of aceitas) await concluirIa(reserva, false);
      await concluirIa(aceitas[0], true); // resultado atrasado não fecha um circuito já aberto
      const ampliado = { ...limites, maxUnidadesHora: 1000 };
      await expect(reservarIa(ampliado, 1)).rejects.toThrow("INDISPONIVEL");
      await db.update(schema.iaGuard).set({ openUntil: sql`clock_timestamp() - interval '1 second'` });
      const sonda = await reservarIa(ampliado, 1);
      expect(sonda.teste).toBe(true);
      await expect(reservarIa(ampliado, 1)).rejects.toThrow("INDISPONIVEL");
      await concluirIa(sonda, true);
      expect((await reservarIa(ampliado, 1)).teste).toBe(false);
    } finally { await db.delete(schema.iaGuard).where(eq(schema.iaGuard.id, 1)); }
  });

  it("expira revisão antiga, respeita prazo menor, preserva lease ativo e libera reimportação", async () => {
    vi.stubEnv("DATABASE_URL", dsn);
    const { db, schema: s } = await import("@/db");
    const { limparImportacoes } = await import("@/modules/importacao/retencao");
    const [loja] = await db.insert(s.stores).values({ name: "Teste", identifier: crypto.randomUUID() }).returning();
    vi.stubEnv("IMPORTACAO_PERFIS_JSON", JSON.stringify({ [loja.id]: { hosts: ["loja.example"], categoriaSlug: "teste", autorizacaoRef: "teste", retencaoDias: 7 } }));
    const dias = (idade: number) => new Date(Date.now() - idade * 86_400_000);
    const url = "https://loja.example/p/1";
    const candidate = { schemaVersion: 1 as const, fatos: {}, sugestao: null, evidencias: [] };
    const [revisao, terminal, recente, rodando, prazoPersistido, terminalRedigido] = await db.insert(s.importJobs).values([
      { canonicalUrl: url, status: "needs_review" as const, createdAt: dias(8), updatedAt: dias(8) },
      { canonicalUrl: `${url}-2`, status: "rejected" as const, createdAt: dias(10), updatedAt: dias(9), finishedAt: dias(9) },
      { canonicalUrl: `${url}-3`, status: "needs_review" as const, createdAt: dias(1), updatedAt: dias(1) },
      { canonicalUrl: `${url}-4`, status: "running" as const, createdAt: dias(10), updatedAt: dias(10), leaseToken: crypto.randomUUID(), leaseExpiresAt: dias(-1) },
      { canonicalUrl: `${url}-5`, status: "needs_review" as const, createdAt: dias(4), updatedAt: dias(4), retentionDays: 3 },
      { canonicalUrl: `${url}-6`, status: "rejected" as const, createdAt: dias(10), updatedAt: dias(2), finishedAt: dias(2) },
    ].map((job) => ({ storeId: loja.id, candidate, ...job }))).returning();
    try {
      expect(await limparImportacoes()).toMatchObject({ expirados: 2, removidos: 1, redigidos: 1 });
      const jobs = await db.select().from(s.importJobs).where(eq(s.importJobs.storeId, loja.id));
      expect(jobs.map(({ id }) => id)).not.toContain(terminal.id);
      for (const { id } of [revisao, prazoPersistido, terminalRedigido]) {
        expect(jobs.find((j) => j.id === id)).toMatchObject({ status: "rejected", canonicalUrl: `expirado:${id}`, candidate: null });
      }
      expect(jobs.find((j) => j.id === recente.id)?.candidate).toEqual(candidate);
      expect(jobs.find((j) => j.id === rodando.id)?.status).toBe("running");
      await expect(db.insert(s.importJobs).values({ storeId: loja.id, canonicalUrl: url })).resolves.toBeDefined();
    } finally {
      await db.delete(s.moderationEvents).where(inArray(s.moderationEvents.entityId, [revisao.id, prazoPersistido.id]));
      await db.delete(s.importJobs).where(eq(s.importJobs.storeId, loja.id));
      await db.delete(s.stores).where(eq(s.stores.id, loja.id));
    }
  });
});
