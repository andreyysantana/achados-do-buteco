import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

const ator = vi.hoisted(() => ({ id: "", nome: "Teste isolado" }));
vi.mock("../src/modules/identidade", () => ({ exigirModerador: async () => ator, exigirMembro: async () => ator, validarOrigemMutacao: async () => {} }));
vi.mock("next/cache", () => ({ unstable_noStore() {}, revalidatePath() {} }));

function sucesso<T>(r: { ok: true; data: T } | { ok: false; error: unknown }) {
  expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
  if (!r.ok) throw new Error("Esperava sucesso");
  return r.data;
}

describe.skipIf(!process.env.DATABASE_URL || process.env.DEMO_SEED_ENABLED !== "true")("catálogo com PostgreSQL", () => {
  afterAll(async () => (await import("../src/db")).pool.end());

  it("repete o seed preservando contagens e vínculos", async () => {
    const { obterProduto } = await import("../src/modules/catalogo");
    const { seedDemo } = await import("../src/db/seed-demo");
    const agora = new Date();
    const primeira = await seedDemo(agora);
    const produto = await obterProduto("teclado-mecanico-65");
    expect(await seedDemo(agora)).toEqual(primeira);
    expect(await obterProduto("teclado-mecanico-65")).toEqual(produto);
    expect(primeira.offers).toBeGreaterThan(0);
    expect(primeira.priceObservations).toBeGreaterThan(0);
  });

  it("filtra, seleciona e diferencia combinações inválidas de IDs não públicos", async () => {
    const { home, listarProdutos, obterProduto } = await import("../src/modules/catalogo");
    const { obterGuia } = await import("../src/modules/guias");
    const { consultarHistorico } = await import("../src/modules/precos");
    expect((await home()).guiaDestaque?.slug).toBe("monitores-para-programar");
    expect((await listarProdutos({ q: "linear", loja: "amazon" })).itens.map((item) => item.slug)).toEqual(["teclado-mecanico-65"]);
    expect((await listarProdutos({ q: "%" })).itens.map((item) => item.slug)).toEqual(["teclado-mecanico-65"]);
    expect((await obterGuia("monitores-para-programar")).produtos.map((item) => item.posicao)).toEqual([1, 2]);
    const p = await obterProduto("teclado-mecanico-65");
    const outra = p.ofertas.find((item) => item.varianteId !== p.selecao.varianteId)!;
    expect((await obterProduto(p.produto.slug, undefined, outra.id)).selecao.varianteId).toBe(outra.varianteId);
    await expect(obterProduto(p.produto.slug, p.selecao.varianteId!, outra.id)).rejects.toMatchObject({ status: 422 });
    await expect(obterProduto(p.produto.slug, undefined, "a1b2c3d4-0000-4000-8000-000000000000")).rejects.toMatchObject({ status: 404 });
    expect(await consultarHistorico({ produtoId: p.produto.id, varianteId: p.selecao.varianteId!, ofertaId: p.selecao.ofertaId! })).toEqual(p.historico);
    const encerrada = await obterProduto("notebook-8gb-256");
    expect(encerrada.ofertas[0]).toMatchObject({ estado: "encerrada", urlSaida: null });
  });

  it("preserva versão e auditoria, reaproveita aviso e preço idempotentes e decide sem efeitos implícitos", async () => {
    const { db, schema } = await import("../src/db");
    const { obterProduto } = await import("../src/modules/catalogo");
    const { adminOferta, adminRevisao, decidirRevisao, registrarPreco, salvarOferta, transicionarOferta } = await import("../src/modules/moderacao");
    const { avisarOfertaEncerrada, definirFavorito, listarFavoritos, sugerirProduto } = await import("../src/modules/membros");
    const { GET: saida } = await import("../src/app/api/ofertas/[id]/saida/route");
    const chave = crypto.randomUUID();
    ator.id = `t4-${chave}`;
    const usuario = { id: ator.id, name: ator.nome, email: `${ator.id}@example.invalid` };
    await db.insert(schema.user).values(usuario);
    let ofertaId: string | undefined;
    try {
      const produto = await obterProduto("teclado-mecanico-65");
      const varianteId = produto.selecao.varianteId!;
      const lojaId = produto.ofertas[0].loja.id;
      const rascunho = sucesso(await salvarOferta({ varianteId, lojaId, anuncioRef: chave, urlAfiliada: `https://example.com/teste/${chave}`, rotuloAfiliado: "Demonstração" }));
      ofertaId = rascunho.id;
      const tentativa = { id: ofertaId, versao: rascunho.versao, destino: "ativa" as const, motivo: "Confirmação" };
      await expect(transicionarOferta(tentativa)).resolves.toMatchObject({ ok: false, error: { status: 422 } });
      const ativar = () => transicionarOferta({ ...tentativa, checagem: { destino: true, correspondencia: true, elegibilidade: true, afiliado: true } });
      const concorrentes = await Promise.all([ativar(), ativar()]);
      expect(concorrentes.filter((c) => c.ok)).toHaveLength(1);
      expect(concorrentes.find((c) => !c.ok)).toMatchObject({ error: { status: 409 } });
      const admin = await adminOferta(ofertaId);
      expect(admin).toMatchObject({ estado: "ativa", versao: 2, destinos: ["em_revisao", "encerrada"] });
      expect(admin.eventos.map((e) => e.acao)).toEqual(["transicionar:ativa", "salvar"]);
      const rota = () => saida(new Request(`https://catalogo.example/api/ofertas/${ofertaId}/saida`), { params: Promise.resolve({ id: ofertaId! }) });
      vi.stubEnv("ENABLE_CLICK_METRICS", "true");
      const respostas = await Promise.all([rota(), rota()]);
      for (const r of respostas) {
        expect(r.status).toBe(302);
        expect(r.headers.get("cache-control")).toBe("no-store");
        expect(r.headers.get("location")).toBe(`https://example.com/teste/${chave}`);
      }
      const [contador] = await db.select().from(schema.offerClickCounts).where(eq(schema.offerClickCounts.offerId, ofertaId));
      expect(contador.total).toBe(2n);

      const entradaPreco = { ofertaId, varianteId, fonteRef: "seed-demo", origemId: chave, centavos: 4500, moeda: "BRL" as const,
        observadoEm: new Date().toISOString(), condicao: "demo-pix" };
      const preco = sucesso(await registrarPreco(entradaPreco));
      expect(preco.criado).toBe(true);
      expect(sucesso(await registrarPreco(entradaPreco))).toEqual({ id: preco.id, criado: false });
      await expect(registrarPreco({ ...entradaPreco, centavos: 4501 })).resolves.toMatchObject({ ok: false, error: { status: 409 } });

      const ids = (await Promise.all([avisarOfertaEncerrada({ ofertaId, motivo: "Indisponível" }), avisarOfertaEncerrada({ ofertaId, motivo: "Outra descrição" })])).map((r) => sucesso(r).id);
      expect(new Set(ids).size).toBe(1);
      const sugestao = sucesso(await sugerirProduto({ descricao: "Sugestão de teste" }));
      const fila = await adminRevisao();
      expect(fila.itens).toEqual(expect.arrayContaining([expect.objectContaining({ tipo: "aviso", ids: [ids[0]] }), expect.objectContaining({ tipo: "sugestao", id: sugestao.id })]));
      const decisao = { tipo: "aviso" as const, ids: [ids[0]], decisao: "aprovada" as const, motivo: "Confirmado" };
      expect(sucesso(await decidirRevisao(decisao))).toEqual({ ids: [ids[0]], estado: "aprovada" });
      await expect(decidirRevisao(decisao)).resolves.toMatchObject({ ok: false, error: { status: 409 } });
      expect((await adminOferta(ofertaId)).estado).toBe("ativa");

      const favorito = { produtoId: produto.produto.id, salvo: true };
      await definirFavorito(favorito);
      await definirFavorito(favorito);
      expect((await listarFavoritos()).total).toBe(1);
      sucesso(await transicionarOferta({ id: ofertaId, versao: 2, destino: "em_revisao", motivo: "Verificação" }));
      const suspensa = await rota();
      // Não revelar existência de oferta inativa: 404 igual ao inexistente.
      expect(suspensa.status).toBe(404);
      expect(suspensa.headers.get("location")).toBeNull();
      const inexistente = await saida(new Request("https://catalogo.example/api/ofertas/a1b2c3d4-0000-4000-8000-000000000000/saida"), {
        params: Promise.resolve({ id: "a1b2c3d4-0000-4000-8000-000000000000" }),
      });
      expect(inexistente.status).toBe(suspensa.status);

      for (let i = 0; i < 4; i++) expect(await sugerirProduto({ descricao: "" })).toMatchObject({ error: { status: 400 } });
      expect(await sugerirProduto({ descricao: "Sugestão excedente" })).toMatchObject({ ok: false, error: { code: "LIMITE_EXCEDIDO", status: 429 } });
      for (let i = 0; i < 8; i++) expect(await avisarOfertaEncerrada({ ofertaId, motivo: "" })).toMatchObject({ error: { status: 400 } });
      expect(await avisarOfertaEncerrada({ ofertaId, motivo: "Aviso excedente" })).toMatchObject({ ok: false, error: { code: "LIMITE_EXCEDIDO", status: 429 } });

      vi.stubEnv("RATE_LIMIT_TRUST_PROXY", "true");
      const saidaInvalida = () => saida(new Request("https://catalogo.example/api/ofertas/invalida/saida", {
        headers: { "x-forwarded-for": "192.0.2.91" },
      }), { params: Promise.resolve({ id: "invalida" }) });
      for (let i = 0; i < 60; i++) expect((await saidaInvalida()).status).toBe(400);
      const limitada = await saidaInvalida();
      expect(limitada.status).toBe(429);
      expect(Number(limitada.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(limitada.headers.get("cache-control")).toBe("no-store");
      expect(limitada.headers.get("location")).toBeNull();
    } finally {
      vi.unstubAllEnvs();
      await db.delete(schema.moderationEvents).where(eq(schema.moderationEvents.authorId, ator.id));
      await db.delete(schema.offerReports).where(eq(schema.offerReports.authorId, ator.id));
      if (ofertaId) {
        await db.delete(schema.priceObservations).where(eq(schema.priceObservations.offerId, ofertaId));
        await db.delete(schema.offers).where(eq(schema.offers.id, ofertaId));
      }
      await db.delete(schema.user).where(eq(schema.user.id, ator.id));
    }
  });
});
