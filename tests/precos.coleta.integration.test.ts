import { eq } from "drizzle-orm";
import { setTimeout } from "node:timers/promises";
import { afterAll, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ fetch: vi.fn(), membro: "" }));
vi.mock("server-only", () => ({}));
vi.mock("undici", () => ({ fetch: mock.fetch, Agent: class { async destroy() {} } }));
vi.mock("node:dns/promises", () => ({ Resolver: class {
  async resolve4() { return ["93.184.216.34"]; }
  async resolve6() { return []; }
  cancel() {}
} }));
vi.mock("@/modules/identidade", () => ({ exigirMembro: async () => ({ id: mock.membro }), validarOrigemMutacao: async () => {} }));
vi.mock("next/cache", () => ({ unstable_noStore: () => {} }));

const dsn = process.env.IMPORTACAO_TEST_DATABASE_URL;
describe.skipIf(!dsn)("coleta e alertas com PostgreSQL descartável", () => {
  afterAll(async () => { await (await import("@/db")).pool.end(); vi.unstubAllEnvs(); });

  it("bloqueia rodada concorrente, grava snapshot e dispara uma vez, preservando privacidade", async () => {
    vi.stubEnv("DATABASE_URL", dsn);
    const { db, schema } = await import("@/db");
    const { rodarColeta, coletarOferta, planejarColeta, persistirColeta } = await import("@/modules/precos/coleta");
    const { consultarVeredito } = await import("@/modules/precos");
    const { contextoOferta } = await import("@/modules/ofertas");
    const membros = await import("@/modules/membros/actions");
    const dono = crypto.randomUUID();
    const outro = crypto.randomUUID();
    const url = "https://loja.example/p/A1";
    const fonte = { fonteRef: "piloto", referencia: "https://loja.example/termos", cobertura: "Piloto", condicao: "pix",
      permiteArmazenar: true, permiteExibir: true, frequenciaHoras: 1, prazoHoras: 24,
      coleta: { hosts: ["loja.example"], urlTemplate: "https://loja.example/p/{listing_id}" } };
    const politica = { fonteReferencia: fonte.fonteRef, fontes: [fonte] };
    const [cat] = await db.insert(schema.categories).values({ name: "Teste", slug: dono }).returning();
    const [produto] = await db.insert(schema.products).values({ categoryId: cat.id, title: "Teste", slug: dono, recommendation: "Teste", status: "published" }).returning();
    const [variante] = await db.insert(schema.productVariants).values({ productId: produto.id, name: "SKU", attributes: { sku: "SKU" } }).returning();
    const [loja] = await db.insert(schema.stores).values({ name: "Teste", identifier: dono, pricePolicy: politica, urlRules: { allowedHosts: ["loja.example"] } }).returning();
    const [oferta] = await db.insert(schema.offers).values({ variantId: variante.id, storeId: loja.id, status: "active", publishedAt: new Date(),
      affiliateUrl: "https://loja.example/afiliado", affiliateLabel: "Link", listingId: "A1", seller: "Loja", couponCode: "FICTICIO" }).returning();
    await db.insert(schema.user).values([dono, outro].map((id) => ({ id, email: `${id}@example.invalid`, name: "Pessoa teste" })));
    const config = { intervaloMinutos: 1, concorrencia: 2 };
    const pagina = (estado: string, sku = "SKU", comPreco = true) => new Response(`<script type="application/ld+json">${JSON.stringify({
      "@type": "Product", name: "Teste", sku, url, offers: { "@type": "Offer", seller: { name: "Loja" }, availability: `https://schema.org/${estado}`,
        ...(comPreco && { price: "100.00", priceCurrency: "BRL", priceSpecification: [
          { name: "Pix", priceCurrency: "BRL", price: "100" }, { name: "Parcela Pix", priceCurrency: "BRL", numberOfInstallments: 3, price: "35.00" },
        ] }),
      },
    })}</script>`, { headers: { "content-type": "text/html" } });

    try {
      mock.membro = dono;
      const entrada = { varianteId: variante.id, alvoCentavos: 11000 };
      const alerta = await membros.criarAlertaPreco(entrada);
      expect(alerta).toMatchObject({ data: { estado: "active" } });
      if (!alerta.ok) throw new Error("Alerta não criado");
      const alertaId = alerta.data.id;
      expect(await membros.criarAlertaPreco(entrada)).toEqual(alerta);
      expect(await membros.criarAlertaPreco({ ...entrada, alvoCentavos: 12000 })).toMatchObject({ error: { status: 409 } });
      expect(await membros.editarAlertaPreco({ alertaId, alvoCentavos: 10000 })).toMatchObject({ data: { alvoCentavos: 10000 } });
      mock.membro = outro;
      expect(await membros.cancelarAlertaPreco({ alertaId })).toMatchObject({ error: { status: 404 } });
      const criadoOutro = await membros.criarAlertaPreco(entrada);
      if (!criadoOutro.ok) throw new Error("Outro alerta não criado");
      expect(await membros.cancelarAlertaPreco({ alertaId: criadoOutro.data.id })).toMatchObject({ data: { estado: "cancelled" } });
      await setTimeout(10);

      let sinalizar!: () => void;
      let soltar!: () => void;
      const inicioFetch = new Promise<void>((resolve) => { sinalizar = resolve; });
      const espera = new Promise<void>((resolve) => { soltar = resolve; });
      mock.fetch.mockImplementationOnce(async () => { sinalizar(); await espera; return pagina("InStock"); });
      const primeira = rodarColeta(config);
      await Promise.race([inicioFetch, primeira]);
      try { await expect(rodarColeta(config)).resolves.toEqual({ estado: "ocupada" }); }
      finally { soltar(); }
      await expect(primeira).resolves.toMatchObject({ estado: "concluida", gravada: 1, falha: 0 });
      expect(mock.fetch.mock.calls[0][0]).toBe(url);
      const [ponto] = await db.select().from(schema.priceObservations).where(eq(schema.priceObservations.offerId, oferta.id));
      expect(ponto).toMatchObject({ availability: "in_stock", installments: { max: 3, installmentCents: 3500 } });
      const contexto = (await contextoOferta(db, oferta.id))!;
      expect(contexto.oferta).toMatchObject({ availability: "in_stock", lastCheckedAt: ponto.observedAt, couponCode: "FICTICIO", version: 1 });
      expect(await consultarVeredito({ ofertaId: oferta.id })).toMatchObject({ estado: "sem_base", precoAtualCentavos: 10000 });
      const plano = planejarColeta(contexto, 1)!;
      const replay = (centavos = 10000) => persistirColeta(contexto, plano, ponto.sourceRecordId, new Date(),
        { centavos, availability: "in_stock", installments: ponto.installments }, 1);
      await expect(replay()).resolves.toBe("repetida");
      await expect(replay(9999)).rejects.toMatchObject({ code: "CONFLITO" });
      expect(await rodarColeta(config)).toMatchObject({ ignorada: 1 });
      expect(mock.fetch).toHaveBeenCalledTimes(1);

      expect(await membros.listarAlertasPreco()).toMatchObject({ data: { itens: [{ id: criadoOutro.data.id, estado: "cancelled", notificacao: null }] } });
      mock.membro = dono;
      expect(await membros.listarAlertasPreco()).toMatchObject({ data: { itens: [{ id: alertaId, estado: "triggered", notificacao: { precoCentavos: 10000 } }] } });
      expect(await membros.marcarAlertaPrecoLido({ alertaId })).toMatchObject({ data: { lidoEm: expect.any(String) } });

      await db.update(schema.offers).set({ lastCheckedAt: new Date(Date.now() - 7200000) }).where(eq(schema.offers.id, oferta.id));
      mock.fetch.mockResolvedValueOnce(pagina("OutOfStock", "OUTRO", false));
      const antes = await contextoOferta(db, oferta.id);
      expect(await rodarColeta(config)).toMatchObject({ falha: 1 });
      expect((await contextoOferta(db, oferta.id))?.oferta.lastCheckedAt).toEqual(antes?.oferta.lastCheckedAt);
      mock.fetch.mockResolvedValueOnce(pagina("OutOfStock", "SKU", false));
      await expect(coletarOferta(antes!, 1, new Date(Date.now() + 60_000))).resolves.toBe("gravada");
      expect((await contextoOferta(db, oferta.id))?.oferta).toMatchObject({ availability: "out_of_stock", installmentsMax: null });
      expect(await db.select().from(schema.priceObservations).where(eq(schema.priceObservations.offerId, oferta.id))).toHaveLength(1);
      await db.update(schema.stores).set({ pricePolicy: { ...politica, fontes: [{ ...fonte, permiteExibir: false }] } }).where(eq(schema.stores.id, loja.id));
      expect(await membros.listarAlertasPreco()).toMatchObject({ data: { itens: [{ notificacao: { estado: "indisponivel" } }] } });
      expect(await rodarColeta(config)).toMatchObject({ ignorada: 1 });
      expect(mock.fetch).toHaveBeenCalledTimes(3);
    } finally {
      for (const id of [dono, outro]) await db.delete(schema.user).where(eq(schema.user.id, id));
      await db.delete(schema.priceObservations).where(eq(schema.priceObservations.offerId, oferta.id));
      await db.delete(schema.offers).where(eq(schema.offers.id, oferta.id));
      await db.delete(schema.stores).where(eq(schema.stores.id, loja.id));
      await db.delete(schema.products).where(eq(schema.products.id, produto.id));
      await db.delete(schema.categories).where(eq(schema.categories.id, cat.id));
    }
  });
});
