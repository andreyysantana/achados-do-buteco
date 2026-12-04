import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

const identidade = vi.hoisted(() => ({ id: crypto.randomUUID() }));
vi.mock("@/modules/identidade", () => ({ exigirModerador: async () => identidade, validarOrigemMutacao: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const dsn = process.env.IMPORTACAO_TEST_DATABASE_URL;
describe.skipIf(!dsn)("ida e volta das edições administrativas", () => {
  afterAll(async () => { await (await import("@/db")).pool.end(); vi.unstubAllEnvs(); });

  it("salva produto/cupom, preserva omissões e telemetria, respeita versão e audita apenas saves válidos", async () => {
    vi.stubEnv("DATABASE_URL", dsn);
    const { db, schema } = await import("@/db");
    const { adminProduto, adminProdutos, adminOferta, adminOfertas, salvarProduto, salvarOferta } = await import("@/modules/moderacao");
    const { recomendacaoPendente } = await import("@/modules/catalogo/comandos");
    const ref = crypto.randomUUID();
    const [categoria] = await db.insert(schema.categories).values({ name: "Edição", slug: ref }).returning();
    const [loja] = await db.insert(schema.stores).values({ name: "Loja", identifier: ref, urlRules: { allowedHosts: ["loja.example"] } }).returning();
    await db.insert(schema.user).values({ id: identidade.id, name: "Moderador fictício", email: `${ref}@example.invalid` });
    try {
      const baseProduto = { categoriaId: categoria.id, titulo: "Teclado", slug: ref, recomendacao: recomendacaoPendente,
        estado: "rascunho" as const, variantes: [{ nome: "Única", atributos: {} }] };
      const editorial = { editorialSummary: "Formato compacto", specs: { Peso: "200 g" }, pros: ["Leve"], contras: ["Sem capa"],
        checks: ["Conferir dimensões"], tags: ["compacto"] };
      const criado = await salvarProduto({ ...baseProduto, ...editorial });
      expect(criado).toMatchObject({ ok: true });
      if (!criado.ok) throw new Error("Produto não criado");
      const produto = await adminProduto(criado.data.id);
      expect(produto).toMatchObject({ ...editorial, versao: 1, estado: "rascunho" });
      expect((await adminProdutos()).itens).toEqual(expect.arrayContaining([expect.objectContaining({ id: produto.id, ...editorial })]));

      const edicaoProduto = { ...baseProduto, id: produto.id, versao: produto.versao, variantes: produto.variantes };
      await expect(salvarProduto({ ...edicaoProduto, estado: "publicado" })).resolves.toMatchObject({ error: { status: 422 } });
      await expect(salvarProduto({ ...edicaoProduto, editorialSummary: null, checks: [] })).resolves.toMatchObject({ data: { versao: 2 } });
      await expect(salvarProduto({ ...edicaoProduto, pros: [] })).resolves.toMatchObject({ error: { status: 409 } });
      expect(await adminProduto(produto.id)).toMatchObject({ ...editorial, editorialSummary: null, checks: [], versao: 2 });

      const baseOferta = { varianteId: produto.variantes[0].id, lojaId: loja.id,
        anuncioRef: "A1", urlAfiliada: "https://loja.example/item", rotuloAfiliado: "Link" };
      const criada = await salvarOferta({ ...baseOferta, couponCode: " DESC10 ", couponNote: "Teste", couponExpiresAt: "2027-03-10T18:00:00-03:00" });
      expect(criada).toMatchObject({ ok: true });
      if (!criada.ok) throw new Error("Oferta não criada");
      const ofertaId = criada.data.id;
      const lastCheckedAt = new Date("2026-11-01T00:00:00Z");
      await db.update(schema.offers).set({ availability: "in_stock", installmentsMax: 3, installmentCents: 100, lastCheckedAt }).where(eq(schema.offers.id, ofertaId));
      const snapshot = { availability: "in_stock", installmentsMax: 3, installmentCents: 100, lastCheckedAt: lastCheckedAt.toISOString() };
      const cupom = { couponCode: "DESC10", couponNote: "Teste", couponExpiresAt: "2027-03-10T21:00:00.000Z" };
      expect(await adminOferta(ofertaId)).toMatchObject({ ...cupom, ...snapshot, versao: 1 });
      expect((await adminOfertas()).itens).toEqual(expect.arrayContaining([expect.objectContaining({ id: ofertaId, ...cupom, ...snapshot })]));

      const edicaoOferta = { ...baseOferta, id: ofertaId, versao: 1 };
      await expect(salvarOferta({ ...edicaoOferta, couponCode: null })).resolves.toMatchObject({ error: { status: 422 } });
      await expect(salvarOferta({ ...edicaoOferta, rotuloAfiliado: "Novo rótulo" })).resolves.toMatchObject({ data: { versao: 2 } });
      expect(await adminOferta(ofertaId)).toMatchObject({ ...cupom, ...snapshot, versao: 2 });
      await expect(salvarOferta({ ...edicaoOferta, couponCode: "VELHO" })).resolves.toMatchObject({ error: { status: 409 } });
      await expect(salvarOferta({ ...edicaoOferta, versao: 2, couponCode: null, couponExpiresAt: null, couponNote: null }))
        .resolves.toMatchObject({ data: { versao: 3 } });
      expect(await adminOferta(ofertaId)).toMatchObject({ ...snapshot, versao: 3, couponCode: null, couponNote: null, couponExpiresAt: null });

      const eventos = await db.select().from(schema.moderationEvents).where(eq(schema.moderationEvents.authorId, identidade.id));
      expect(eventos.filter((e) => e.entityId === produto.id && e.action === "salvar")).toHaveLength(2);
      expect(eventos.filter((e) => e.entityId === ofertaId && e.action === "salvar")).toHaveLength(3);
    } finally {
      await db.delete(schema.moderationEvents).where(eq(schema.moderationEvents.authorId, identidade.id));
      await db.delete(schema.offers).where(eq(schema.offers.storeId, loja.id));
      const ids = (await db.select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.categoryId, categoria.id))).map(({ id }) => id);
      if (ids.length) await db.delete(schema.products).where(inArray(schema.products.id, ids));
      await db.delete(schema.user).where(eq(schema.user.id, identidade.id));
      await db.delete(schema.stores).where(eq(schema.stores.id, loja.id));
      await db.delete(schema.categories).where(eq(schema.categories.id, categoria.id));
    }
  });
});
