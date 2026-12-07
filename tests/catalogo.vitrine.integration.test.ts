import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_noStore: () => {} }));
const dsn = process.env.IMPORTACAO_TEST_DATABASE_URL;

describe.skipIf(!dsn)("busca e vitrine sobre PostgreSQL descartável", () => {
  afterAll(async () => { await (await import("@/db")).pool.end(); vi.unstubAllEnvs(); });

  it("ordena busca pública; projeta o preço por loja e preserva as regras de visibilidade", async () => {
    vi.stubEnv("DATABASE_URL", dsn);
    const { db, schema: s } = await import("@/db");
    const { GET } = await import("@/app/api/busca/route");
    const { home, listarProdutos, obterProduto } = await import("@/modules/catalogo");
    const ref = crypto.randomUUID();
    const agora = new Date();
    const ontem = new Date(+agora - 24 * 3600000);
    const futuro = new Date(+agora + 3600000);
    const fonte = { fonteRef: "teste", referencia: "https://loja.example/termos", cobertura: "Teste", condicao: "pix",
      permiteArmazenar: true, permiteExibir: true, frequenciaHoras: 12, prazoHoras: 48 };
    const pricePolicy = { fonteReferencia: fonte.fonteRef, fontes: [fonte] };
    const [cat] = await db.insert(s.categories).values({ name: "Áção", slug: `cat-${ref}` }).returning();
    const [promo, prefixo, modelo, rascunho, apenasEncerrado, ...demais] = await db.insert(s.products).values([
      { title: "Ação", editorialSummary: "Resumo", specs: { Peso: "30 g" }, pros: ["Leve"], contras: ["Pequeno"], checks: ["Carga"], tags: ["leve"] },
      { title: "Ação móvel %" }, { title: "ZZZ" }, { title: "Ação escondida", status: "draft" as const }, { title: "Sem ofertas atuais" },
      ...Array.from({ length: 5 }, (_, i) => ({ title: `Tema ${i} de ação` })),
    ].map((p, i) => ({ categoryId: cat.id, recommendation: "Teste", slug: `${ref}-${i}`, publishedAt: agora, status: "published" as const, ...p }))).returning();
    const [var1, var2, var3] = await db.insert(s.productVariants).values([
      { productId: promo.id, name: "Primeira" }, { productId: promo.id, name: "Segunda" }, { productId: apenasEncerrado.id, name: "Única" },
      { productId: modelo.id, name: "Variante", attributes: { modelo: "CAIXA AÇÃO" } },
    ]).returning();
    const lojas = await db.insert(s.stores).values(["A", "B", "C"].map((name) => ({ name, identifier: `${ref}-${name.toLowerCase()}`,
      urlRules: { allowedHosts: ["loja.example"] }, pricePolicy: name === "C" ? {} : pricePolicy }))).returning();
    const [a, b, c, encerrada] = await db.insert(s.offers).values([
      { variantId: var1.id, storeId: lojas[0].id, couponCode: "ATUAL", couponExpiresAt: futuro, installmentsMax: 3, installmentCents: 350 },
      { variantId: var2.id, storeId: lojas[1].id, couponCode: "EXPIRADO", couponExpiresAt: ontem },
      { variantId: var1.id, storeId: lojas[2].id },
      { variantId: var3.id, storeId: lojas[0].id, status: "ended" as const, endedAt: agora },
    ].map((o, i) => ({ status: "active" as const, availability: "in_stock" as const, lastCheckedAt: agora,
      publishedAt: ontem, affiliateUrl: "https://loja.example/p/item", affiliateLabel: "Comprar", listingId: `${ref}-${i}`, ...o }))).returning();
    const [guia, guiaDraft] = await db.insert(s.guides).values([
      { title: "Ação: guia", status: "published" as const, publishedAt: agora }, { title: "Ação privada", status: "draft" as const },
    ].map((g, i) => ({ ...g, slug: `${ref}-${i}`, summary: "Resumo", content: "Conteúdo" }))).returning();
    const idOfertas = [a.id, b.id, c.id, encerrada.id];
    const idProdutos = [promo, prefixo, modelo, rascunho, apenasEncerrado, ...demais].map((p) => p.id);
    try {
      await db.insert(s.priceObservations).values([
        { offerId: a.id, amountCents: 1000, observedAt: agora }, { offerId: a.id, amountCents: 1200, observedAt: ontem },
        { offerId: a.id, amountCents: 1, observedAt: ontem, conditions: "boleto" },
        { offerId: b.id, amountCents: 2000, observedAt: agora }, { offerId: c.id, amountCents: 1, observedAt: agora },
        { offerId: encerrada.id, amountCents: 1800, observedAt: ontem },
      ].map((p, i) => ({ sourceReference: "teste", sourceRecordId: `${i}`, availability: "in_stock" as const, conditions: "pix", ...p })));
      const buscar = async (params: string) => {
        const res = await GET(new Request(`http://app.invalid/api/busca?${params}`));
        expect(res.status).toBe(200);
        return res.json();
      };
      const busca = await buscar("q=aCAo");
      expect(busca.produtos).toHaveLength(5);
      expect(busca.produtos.slice(0, 2)).toEqual([promo, prefixo].map((p) => ({ id: p.id, titulo: p.title, slug: p.slug, url: `/produtos/${p.slug}` })));
      expect(busca.produtos).not.toContainEqual(expect.objectContaining({ id: rascunho.id }));
      expect(busca.categorias).toEqual([expect.objectContaining({ id: cat.id })]);
      expect(busca.guias).toEqual([expect.objectContaining({ id: guia.id })]);
      expect(await buscar("q=%25&tipo=produto")).toEqual({ produtos: [expect.objectContaining({ id: prefixo.id })], categorias: [], guias: [] });
      expect((await buscar("q=caixa%20acao&tipo=produto")).produtos).toEqual([expect.objectContaining({ id: modelo.id })]);

      const vitrine = (await listarProdutos({ categoria: cat.slug })).itens;
      const card = vitrine.find((p) => p.id === promo.id);
      expect(card).toMatchObject({ selo: "menor_preco", url: `/produtos/${promo.slug}?variante=${var1.id}`, melhorOferta: {
        id: a.id, precoAtualCentavos: 1000, couponCode: "ATUAL", availability: "in_stock", veredito: { estado: "novo_minimo" } } });
      expect(vitrine.find((p) => p.id === apenasEncerrado.id)).toMatchObject({ selo: "encerrada", melhorOferta: null, estadoOferta: "sem_ofertas" });
      // Payload público não expõe estados editoriais internos.
      expect(vitrine.every((p) => p.estadoOferta === "ativa" || p.estadoOferta === "sem_ofertas")).toBe(true);
      expect((await home()).produtosRecentes.every((p) => "melhorOferta" in p)).toBe(true);
      expect((await listarProdutos({ loja: lojas[1].identifier })).itens).toEqual([expect.objectContaining({ melhorOferta: expect.objectContaining({ id: b.id, couponCode: null, precoAtualCentavos: 2000 }) })]);

      const detalhe = await obterProduto(promo.slug, undefined, undefined, 90);
      expect(detalhe.produto).toMatchObject({ editorialSummary: "Resumo", specs: { Peso: "30 g" }, pros: ["Leve"], contras: ["Pequeno"], checks: ["Carga"], tags: ["leve"] });
      expect(detalhe.selecao).toEqual({ varianteId: var1.id, ofertaId: a.id, melhorOfertaId: a.id });
      expect(detalhe.ofertas.find((o) => o.id === a.id)).toMatchObject({ installments: { max: 3, installmentCents: 350 }, vereditos: { 30: { estado: "novo_minimo" }, 90: { menorAnteriorCentavos: 1200 } } });
      expect(detalhe.ofertas.find((o) => o.id === c.id)).toMatchObject({ precoAtualCentavos: null, availability: "unknown" });
    } finally {
      await db.delete(s.priceObservations).where(inArray(s.priceObservations.offerId, idOfertas));
      await db.delete(s.offers).where(inArray(s.offers.id, idOfertas));
      await db.delete(s.stores).where(inArray(s.stores.id, lojas.map(({ id }) => id)));
      await db.delete(s.products).where(inArray(s.products.id, idProdutos));
      await db.delete(s.guides).where(inArray(s.guides.id, [guia.id, guiaDraft.id]));
      await db.delete(s.categories).where(eq(s.categories.id, cat.id));
    }
  });
});
