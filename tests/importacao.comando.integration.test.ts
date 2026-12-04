import { readFileSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ coleta: vi.fn(), ia: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/modules/importacao/coleta", () => ({ coletarHtml: mocks.coleta }));
vi.mock("@/modules/ia/cliente", async (original) => ({ ...await original<typeof import("@/modules/ia/cliente")>(), sugerirEditorial: mocks.ia }));

const dsn = process.env.IMPORTACAO_TEST_DATABASE_URL;
describe.skipIf(!dsn)("comando de importação com PostgreSQL descartável", () => {
  afterAll(async () => { await (await import("../src/db")).pool.end(); vi.unstubAllEnvs(); });

  it("deduplica job concorrente, persiste rascunhos e auditoria, e permite fallback sem IA", async () => {
    vi.stubEnv("DATABASE_URL", dsn);
    const { db, schema } = await import("../src/db");
    const { importarRascunho } = await import("@/modules/importacao/comandos");
    const { falha } = await import("@/modules/contratos");
    const ator = crypto.randomUUID();
    const categoria = `teste-${ator}`;
    const url = "https://loja.example/item?variante=preta";
    const afiliada = "https://loja.example/item?variante=preta&tag=afiliado-ficticio";
    const html = readFileSync(new URL("./fixtures/importacao/produto.html", import.meta.url), "utf8");
    const [cat] = await db.insert(schema.categories).values({ name: "Categoria teste", slug: categoria }).returning();
    const [loja] = await db.insert(schema.stores).values({ name: "Loja de teste", identifier: ator, urlRules: { allowedHosts: ["loja.example"] } }).returning();
    await db.insert(schema.user).values({ id: ator, email: `${ator}@example.invalid`, name: "Teste" });
    vi.stubEnv("IMPORTACAO_PERFIS_JSON", JSON.stringify({ [loja.id]: { hosts: ["loja.example"], categoriaSlug: categoria,
      autorizacaoRef: "Fixture autorizada", removerTracking: ["utm_source"], anuncios: [{ urlColeta: url, urlAfiliada: afiliada,
        rotuloAfiliado: "Link afiliado", anuncioRef: "ANUNCIO-1", sku: "TECLADO-P", vendedor: "Loja Oficial" }] } }));

    try {
      let iniciou!: () => void;
      let liberar!: () => void;
      const iniciada = new Promise<void>((resolve) => { iniciou = resolve; });
      const barreira = new Promise<void>((resolve) => { liberar = resolve; });
      mocks.coleta.mockImplementationOnce(async () => { iniciou(); await barreira; return { url, html }; });
      mocks.ia.mockResolvedValueOnce({ schemaVersion: 1, specs: { Largura: { valor: "999 cm", evidencias: ["e3"] } },
        pros: [{ valor: "Característica inventada", evidencias: ["e1"] }, { valor: "Teclado com cabo removível.", evidencias: ["e2"] }],
        checks: [{ valor: "Conferir Largura", evidencias: ["e3"] }] });
      const primeira = importarRascunho({ url: `${url}&utm_source=demo`, lojaId: loja.id }, ator);
      await Promise.race([iniciada, primeira]);
      try {
        await expect(importarRascunho({ url, lojaId: loja.id }, ator)).resolves.toMatchObject({ estado: "running", reutilizado: true, productId: null });
      } finally { liberar(); }
      const res = await primeira;
      const [produto] = await db.select().from(schema.products).where(eq(schema.products.id, res.jobId));
      const [variante] = await db.select().from(schema.productVariants).where(eq(schema.productVariants.productId, produto.id));
      const [oferta] = await db.select().from(schema.offers).where(eq(schema.offers.variantId, variante.id));
      const [job] = await db.select().from(schema.importJobs).where(eq(schema.importJobs.id, res.jobId));
      expect(res).toMatchObject({ estado: "needs_review", productId: produto.id, reutilizado: false });
      expect(produto).toMatchObject({ status: "draft", categoryId: cat.id, imageLicense: null, specs: { Largura: "30 cm" },
        pros: ["Teclado com cabo removível."], checks: ["Conferir Largura"] });
      expect(oferta).toMatchObject({ status: "draft", affiliateUrl: afiliada, listingId: "ANUNCIO-1", seller: "Loja Oficial", couponCode: null, lastCheckedAt: null });
      expect(await db.select().from(schema.priceObservations).where(eq(schema.priceObservations.offerId, oferta.id))).toEqual([]);
      expect(job).toMatchObject({ status: "needs_review", productId: null, offerId: null, leaseToken: null, candidate: { sugestao: { specs: {} } } });
      await expect(importarRascunho({ url, lojaId: loja.id }, ator)).resolves.toEqual({ ...res, reutilizado: true });
      expect(mocks.coleta).toHaveBeenCalledTimes(1);

      const segundaUrl = "https://loja.example/outro";
      mocks.coleta.mockResolvedValueOnce({ url: segundaUrl, html: '<meta property="og:title" content="Mouse">' });
      mocks.ia.mockRejectedValueOnce(new Error("mensagem privada de teste"));
      const fallback = await importarRascunho({ url: segundaUrl, lojaId: loja.id }, ator);
      const [fallbackJob] = await db.select().from(schema.importJobs).where(eq(schema.importJobs.id, fallback.jobId));
      expect(fallbackJob).toMatchObject({ status: "needs_review", candidate: { sugestao: null, fatos: { titulo: "Mouse" } } });
      expect(await db.select().from(schema.offers).where(eq(schema.offers.storeId, loja.id))).toHaveLength(1);

      const bloqueada = "https://loja.example/destino-bloqueado";
      mocks.coleta.mockImplementationOnce(() => falha("REGRA_INVALIDA"));
      await expect(importarRascunho({ url: bloqueada, lojaId: loja.id }, ator)).rejects.toMatchObject({ code: "REGRA_INVALIDA" });
      const jobs = await db.select().from(schema.importJobs).where(eq(schema.importJobs.storeId, loja.id));
      expect(jobs.find((j) => j.canonicalUrl === bloqueada)).toMatchObject({ status: "failed", candidate: null, errorCode: "REGRA_INVALIDA", leaseToken: null });
      expect((await db.select().from(schema.moderationEvents).where(eq(schema.moderationEvents.authorId, ator))).map((e) => e.reason))
        .toEqual(expect.arrayContaining(["RASCUNHO_V1", "IA_INDISPONIVEL", "REGRA_INVALIDA"]));
    } finally {
      const ids = (await db.delete(schema.importJobs).where(eq(schema.importJobs.storeId, loja.id)).returning()).map((job) => job.id);
      await db.delete(schema.offers).where(eq(schema.offers.storeId, loja.id));
      if (ids.length) await db.delete(schema.products).where(inArray(schema.products.id, ids));
      await db.delete(schema.moderationEvents).where(eq(schema.moderationEvents.authorId, ator));
      await db.delete(schema.user).where(eq(schema.user.id, ator));
      await db.delete(schema.stores).where(eq(schema.stores.id, loja.id));
      await db.delete(schema.categories).where(eq(schema.categories.id, cat.id));
    }
  });
});
