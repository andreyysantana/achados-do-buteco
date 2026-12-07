import { createHash } from "node:crypto";
import { count, eq, sql, and, isNull } from "drizzle-orm";
import { db as banco, schema, type Transacao } from ".";

type SeedProduct = {
  slug: string;
  title: string;
  category: string;
  recommendation: string;
  variants: string[];
  store: string;
  listingId: string;
  priceCents: number;
  status: "active" | "ended";
  demonstrarPreco?: boolean;
};

const categories = [
  { name: "Monitores", slug: "monitores", sortOrder: 1 },
  { name: "Teclados", slug: "teclados", sortOrder: 2 },
  { name: "Armazenamento", slug: "armazenamento", sortOrder: 3 },
  { name: "Notebooks", slug: "notebooks", sortOrder: 4 },
  { name: "Perifericos", slug: "perifericos", sortOrder: 5 },
  { name: "CPU", slug: "cpu", sortOrder: 6 },
  { name: "Placa-mae", slug: "placa-mae", sortOrder: 7 },
  { name: "Memoria", slug: "memoria", sortOrder: 8 },
  { name: "Placa de video", slug: "placa-de-video", sortOrder: 9 },
  { name: "SSD", slug: "ssd", sortOrder: 10 },
  { name: "Fonte", slug: "fonte", sortOrder: 11 },
  { name: "Gabinete", slug: "gabinete", sortOrder: 12 },
  { name: "Cooler", slug: "cooler", sortOrder: 13 },
];

const stores = [
  {
    name: "Mercado Livre",
    identifier: "mercado-livre",
    allowedHosts: ["mercadolivre.com.br", "www.mercadolivre.com.br", "produto.mercadolivre.com.br", "mercadolivre.com"],
  },
  {
    name: "Amazon",
    identifier: "amazon",
    allowedHosts: ["amazon.com.br", "amzn.to"],
  },
  {
    name: "Magalu",
    identifier: "magalu",
    allowedHosts: ["magazineluiza.com.br", "magazinevoce.com.br"],
  },
  {
    // Loja dedicada às peças de montagem. Usa condição "pix" (à vista) para que
    // o preço de demonstração seja projetado e somado no total da montagem.
    name: "Loja Demo Montagem",
    identifier: "demo-montagem",
    allowedHosts: ["example.com"],
    condicao: "pix",
  },
];

const demoCondicao = "demo-pix";
function politicaPara(condicao: string) {
  return { fonteReferencia: "seed-demo", fontes: [{ fonteRef: "seed-demo", referencia: "https://example.com/demo",
    cobertura: "Amostras fictícias de demonstração", condicao, permiteArmazenar: true, permiteExibir: true,
    frequenciaHoras: 72, prazoHoras: 96 }] };
}
function diasObservacao(slug: string): number[] {
  return slug === "headset-usb" ? [120, 116, 112] : slug === "mouse-sem-fio" ? [61, 46, 1] :
    slug === "ssd-nvme-1tb" ? [25, 21, 16] : [10, 5, 1];
}
function dataObservacao(agora: Date, dia: number) {
  return new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() - dia, 12));
}

const products: SeedProduct[] = [
  {
    slug: "monitor-27-qhd-144hz",
    title: "Monitor 27\" QHD 144Hz",
    category: "monitores",
    recommendation:
      "Boa densidade de pixels e taxa de atualizacao para programar e jogar.",
    variants: ["27 polegadas"],
    store: "amazon",
    listingId: "ML-27QHD-144",
    priceCents: 189990,
    status: "active",
  },
  {
    slug: "monitor-24-fhd-ips",
    title: "Monitor 24\" Full HD IPS",
    category: "monitores",
    recommendation:
      "Opcao de entrada para quem precisa de duas telas sem gastar muito.",
    variants: ["24 polegadas"],
    store: "mercado-livre",
    listingId: "ML-24FHD-IPS",
    priceCents: 89900,
    status: "active",
  },
  {
    slug: "teclado-mecanico-65",
    title: "Teclado mecanico 65%",
    category: "teclados",
    recommendation:
      "Layout compacto com bom custo-beneficio para quem digita o dia inteiro.",
    variants: ["Switch linear", "Switch tactile"],
    store: "amazon",
    listingId: "AMZ-KB65",
    priceCents: 44900,
    status: "active",
  },
  {
    slug: "teclado-membrana-abnt2",
    title: "Teclado de membrana ABNT2",
    category: "teclados",
    recommendation:
      "Alternativa silenciosa e barata para escritorios compartilhados.",
    variants: ["ABNT2"],
    store: "magalu",
    listingId: "MAG-KB-MEMB",
    priceCents: 12990,
    status: "active",
  },
  {
    slug: "ssd-nvme-1tb",
    title: "SSD NVMe 1 TB",
    category: "armazenamento",
    recommendation:
      "Espaco e velocidade para projetos, containers e ambientes de desenvolvimento.",
    variants: ["1 TB"],
    store: "amazon",
    listingId: "AMZ-SSD1TB",
    priceCents: 42900,
    status: "active",
  },
  {
    slug: "hd-externo-2tb",
    title: "HD externo 2 TB",
    category: "armazenamento",
    recommendation:
      "Backup local simples para fotos, bruto de video e arquivos antigos.",
    variants: ["2 TB"],
    store: "mercado-livre",
    listingId: "ML-HD2TB",
    priceCents: 54900,
    status: "active",
  },
  {
    slug: "notebook-16gb-512",
    title: "Notebook 16 GB / 512 GB",
    category: "notebooks",
    recommendation:
      "Configuracao equilibrada para desenvolvimento com varias ferramentas abertas.",
    variants: ["16 GB / 512 GB"],
    store: "mercado-livre",
    listingId: "ML-NB16-512",
    priceCents: 379900,
    status: "active",
  },
  {
    slug: "notebook-8gb-256",
    title: "Notebook 8 GB / 256 GB",
    category: "notebooks",
    recommendation:
      "Para estudo e tarefas leves. A oferta de demonstracao foi encerrada.",
    variants: ["8 GB / 256 GB"],
    store: "magalu",
    listingId: "MAG-NB8-256",
    priceCents: 249900,
    status: "ended",
  },
  {
    slug: "mouse-sem-fio",
    title: "Mouse sem fio",
    category: "perifericos",
    recommendation:
      "Modelo compacto para uso diario, com bateria de longa duracao.",
    variants: ["Preto"],
    store: "amazon",
    listingId: "AMZ-MOUSE",
    priceCents: 19900,
    status: "active",
  },
  {
    slug: "headset-usb",
    title: "Headset USB com microfone",
    category: "perifericos",
    recommendation:
      "Bom para calls e gravacoes casuais sem depender de placa de som dedicada.",
    variants: ["Com microfone"],
    store: "mercado-livre",
    listingId: "ML-HEADSET",
    priceCents: 24900,
    status: "active",
  },
  {
    slug: "cpu-demo-ryzen-5",
    title: "CPU Ryzen 5 (demonstração)",
    category: "cpu",
    recommendation:
      "Processador de seis núcleos para produtividade e jogos casuais.",
    variants: ["AM4"],
    store: "demo-montagem",
    listingId: "DEMO-CPU-1",
    priceCents: 109990,
    status: "active",
    demonstrarPreco: true,
  },
  {
    slug: "placa-mae-demo-b550",
    title: "Placa-mãe B550 (demonstração)",
    category: "placa-mae",
    recommendation:
      "Chipset B550 com suporte a PCIe 4.0 para builds de custo médio.",
    variants: ["ATX"],
    store: "demo-montagem",
    listingId: "DEMO-MB-1",
    priceCents: 79990,
    status: "active",
    demonstrarPreco: true,
  },
  {
    slug: "memoria-demo-16gb",
    title: "Memória 16 GB DDR4 (demonstração)",
    category: "memoria",
    recommendation:
      "Kit de 16 GB para multitarefa confortável no dia a dia.",
    variants: ["2x8 GB"],
    store: "demo-montagem",
    listingId: "DEMO-RAM-1",
    priceCents: 27990,
    status: "active",
    demonstrarPreco: true,
  },
  {
    slug: "placa-de-video-demo-rtx",
    title: "Placa de vídeo RTX (demonstração)",
    category: "placa-de-video",
    recommendation:
      "GPU de entrada para jogos em 1080p e aceleração de edição.",
    variants: ["8 GB"],
    store: "demo-montagem",
    listingId: "DEMO-GPU-1",
    priceCents: 189990,
    status: "active",
    demonstrarPreco: true,
  },
  {
    slug: "ssd-demo-nvme-1tb",
    title: "SSD NVMe 1 TB (demonstração)",
    category: "ssd",
    recommendation:
      "Armazenamento rápido para o sistema, jogos e projetos.",
    variants: ["1 TB"],
    store: "demo-montagem",
    listingId: "DEMO-SSD-1",
    priceCents: 39990,
    status: "active",
    demonstrarPreco: true,
  },
  {
    slug: "fonte-demo-650w",
    title: "Fonte 650W 80 Plus (demonstração)",
    category: "fonte",
    recommendation:
      "Fonte confiável para builds com GPU de entrada e margem de folga.",
    variants: ["650W"],
    store: "demo-montagem",
    listingId: "DEMO-PSU-1",
    priceCents: 34990,
    status: "active",
    demonstrarPreco: true,
  },
  {
    slug: "gabinete-demo-mid-tower",
    title: "Gabinete mid-tower (demonstração)",
    category: "gabinete",
    recommendation:
      "Gabinete com bom fluxo de ar e espaço para cabos.",
    variants: ["Mid-tower"],
    store: "demo-montagem",
    listingId: "DEMO-CASE-1",
    priceCents: 29990,
    status: "active",
    demonstrarPreco: true,
  },
  {
    slug: "cooler-demo-air",
    title: "Cooler a ar (demonstração)",
    category: "cooler",
    recommendation:
      "Dissipador a ar silencioso para CPUs de até 150W.",
    variants: ["120mm"],
    store: "demo-montagem",
    listingId: "DEMO-COOLER-1",
    priceCents: 17990,
    status: "active",
    demonstrarPreco: true,
  },
];

const licencaImagemDemo = "Arquivo próprio (Achados do Buteco) — ilustração de demonstração; uso livre neste projeto.";
const imagensDemo: Record<string, string> = {
  "monitor-27-qhd-144hz": "/produtos/monitor.svg",
  "monitor-24-fhd-ips": "/produtos/monitor.svg",
  "teclado-mecanico-65": "/produtos/teclado.svg",
  "teclado-membrana-abnt2": "/produtos/teclado.svg",
  "ssd-nvme-1tb": "/produtos/ssd.svg",
  "hd-externo-2tb": "/produtos/hd.svg",
  "notebook-16gb-512": "/produtos/notebook.svg",
  "notebook-8gb-256": "/produtos/notebook.svg",
  "mouse-sem-fio": "/produtos/mouse.svg",
  "headset-usb": "/produtos/headset.svg",
};

const guides = [
  {
    slug: "monitores-para-programar",
    title: "Monitores para programar",
    summary: "Como escolher um monitor confortavel para longas jornadas de codigo.",
    content:
      "Guia de demonstracao com criterios de tamanho, resolucao e ergonomia para programacao.",
    productSlugs: ["monitor-27-qhd-144hz", "monitor-24-fhd-ips"],
  },
  {
    slug: "setup-inicial-de-home-office",
    title: "Setup inicial de home office",
    summary: "Achados para montar um espaco de trabalho funcional com pouco orcamento.",
    content:
      "Guia de demonstracao reunindo perifericos e armazenamento para um setup inicial.",
    productSlugs: [
      "teclado-membrana-abnt2",
      "mouse-sem-fio",
      "headset-usb",
      "ssd-nvme-1tb",
    ],
  },
];

export async function seedDemo(agora = new Date()) {
  if (process.env.NODE_ENV === "production" || process.env.DEMO_SEED_ENABLED !== "true") {
    throw new Error("Seed permitido somente fora de produção com DEMO_SEED_ENABLED=true.");
  }
  return banco.transaction((tx) => popularDemo(tx, agora));
}

function idDemo(...chave: (string | number)[]) {
  const hex = createHash("sha256").update(JSON.stringify(["achados-demo-v1", ...chave])).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function popularDemo(db: Transacao, agora: Date) {
  await db.execute(sql`select pg_advisory_xact_lock(621833)`);
  const publishedAt = new Date("2026-01-01T12:00:00.000Z");
  const encerradaEm = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()));

  await db
    .insert(schema.categories)
    .values(categories.map((item) => ({ ...item, id: idDemo("categoria", item.slug) })))
    .onConflictDoNothing({ target: schema.categories.slug });

  const categoryRows = await db.select().from(schema.categories);
  const categoryIdBySlug = new Map(categoryRows.map((row) => [row.slug, row.id]));

  await db
    .insert(schema.stores)
    .values(
      stores.map((store) => ({
        id: idDemo("loja", store.identifier),
        name: store.name,
        identifier: store.identifier,
        isActive: true,
        urlRules: { allowedHosts: ["example.com", ...store.allowedHosts] },
        pricePolicy: politicaPara(store.condicao ?? demoCondicao),
      })),
    )
    .onConflictDoNothing({ target: schema.stores.identifier });

  const storeRows = await db.select().from(schema.stores);
  // Backfill apenas lojas de uma carga legada identificada pelo destino fictício.
  await db.update(schema.stores).set({ pricePolicy: politicaPara(demoCondicao), urlRules: sql`jsonb_set(${schema.stores.urlRules}, '{allowedHosts}', (${schema.stores.urlRules}->'allowedHosts') || '["example.com"]'::jsonb)` })
    .where(sql`${schema.stores.pricePolicy} = '{}'::jsonb and exists (select 1 from offers o where o.store_id = ${schema.stores.id} and o.affiliate_url like 'https://example.com/afiliado/%' and o.seller = 'Loja de demonstracao')`);
  const storeIdByIdentifier = new Map(
    storeRows.map((row) => [row.identifier, row.id]),
  );

  for (const product of products) {
    const categoryId = categoryIdBySlug.get(product.category);
    if (!categoryId) {
      throw new Error(`Categoria ausente: ${product.category}`);
    }

    await db
      .insert(schema.products)
      .values({
        id: idDemo("produto", product.slug),
        categoryId,
        title: product.title,
        slug: product.slug,
        recommendation: product.recommendation,
        imageUrl: imagensDemo[product.slug] ?? null,
        imageLicense: imagensDemo[product.slug] ? licencaImagemDemo : null,
        status: "published",
        publishedAt,
      })
      .onConflictDoNothing({ target: schema.products.slug });
  }

  const productRows = await db.select().from(schema.products);
  const productIdBySlug = new Map(
    productRows.map((row) => [row.slug, row.id]),
  );

  for (const product of products) {
    const productId = productIdBySlug.get(product.slug);
    if (!productId) {
      throw new Error(`Produto ausente: ${product.slug}`);
    }

    for (const variantName of product.variants) {
      await db
        .insert(schema.productVariants)
        .values({
          id: idDemo("variante", product.slug, variantName),
          productId,
          name: variantName,
          attributes: {},
        })
        .onConflictDoNothing({
          target: [schema.productVariants.productId, schema.productVariants.name],
        });
    }
  }

  const variantRows = await db.select().from(schema.productVariants);
  const variantIdByKey = new Map(
    variantRows.map((row) => [`${row.productId}::${row.name}`, row.id]),
  );

  for (const product of products) {
    const productId = productIdBySlug.get(product.slug);
    const storeId = storeIdByIdentifier.get(product.store);
    if (!productId || !storeId) {
      throw new Error(`Vinculo ausente para ${product.slug}`);
    }

    for (const variantName of product.variants) {
      const variantId = variantIdByKey.get(`${productId}::${variantName}`);
      if (!variantId) {
        throw new Error(`Variante ausente: ${product.slug} / ${variantName}`);
      }

      const variantSlug = variantName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const affiliateUrl = `https://example.com/afiliado/${product.slug}-${variantSlug}-${product.store}`;
      const lastCheckedAt = product.demonstrarPreco ? dataObservacao(agora, 1) : null;

      await db
        .insert(schema.offers)
        .values({
          id: idDemo("oferta", product.slug, variantName, product.store),
          variantId,
          storeId,
          seller: "Loja de demonstracao",
          listingId: product.listingId,
          affiliateUrl,
          affiliateLabel: "Link fictício de afiliado (demonstração)",
          status: product.status,
          availability: product.demonstrarPreco ? "in_stock" : "unknown",
          lastCheckedAt,
          publishedAt,
          endedAt: product.status === "ended" ? encerradaEm : null,
        })
        .onConflictDoNothing();
    }
  }

  const offerRows = await db.select().from(schema.offers);
  await db.update(schema.offers).set({ affiliateLabel: "Link fictício de afiliado (demonstração)" }).where(
    sql`${schema.offers.affiliateLabel} = '' and ${schema.offers.affiliateUrl} like 'https://example.com/afiliado/%' and ${schema.offers.seller} = 'Loja de demonstracao'`);

  // Backfill idempotente das imagens dos cadastros de demonstração já existentes.
  // Identifica pelo slug do seed e por uma oferta fictícia vinculada, preserva
  // imagens já cadastradas e não toca em produtos reais.
  for (const product of products) {
    const imagemUrl = imagensDemo[product.slug];
    if (!imagemUrl) continue;
    await db
      .update(schema.products)
      .set({ imageUrl: imagemUrl, imageLicense: licencaImagemDemo })
      .where(and(
        eq(schema.products.slug, product.slug),
        isNull(schema.products.imageUrl),
        sql`exists (
          select 1 from ${schema.offers} o
          join ${schema.productVariants} v on v.id = o.variant_id
          where v.product_id = ${schema.products.id}
            and o.seller = 'Loja de demonstracao'
            and o.affiliate_url like 'https://example.com/afiliado/%'
        )`,
      ));
  }

  for (const product of products) {
    const productId = productIdBySlug.get(product.slug);
    if (!productId) continue;

    for (const variantName of product.variants) {
      const variantId = variantIdByKey.get(`${productId}::${variantName}`);
      if (!variantId) continue;

      const offer = offerRows.find(
        (row) =>
          row.variantId === variantId &&
          row.storeId === storeIdByIdentifier.get(product.store) && row.listingId === product.listingId &&
          row.seller === "Loja de demonstracao" && row.affiliateUrl.startsWith("https://example.com/afiliado/"),
      );
      if (!offer) continue;

      if (product.status === "ended" && offer.status === "ended" && offer.endedAt?.getTime() !== encerradaEm.getTime()) {
        await db.update(schema.offers).set({ endedAt: encerradaEm }).where(eq(schema.offers.id, offer.id));
      }

      const amountSteps = [100, 97, 102];
      const dias = diasObservacao(product.slug);
      const condicao = stores.find((loja) => loja.identifier === product.store)?.condicao ?? demoCondicao;
      const availability = product.demonstrarPreco ? "in_stock" : "unknown";
      for (const [index, dia] of dias.entries()) {
        const observedAt = dataObservacao(agora, dia);
        await db
          .insert(schema.priceObservations)
          .values({
            id: idDemo("observacao", product.slug, variantName, product.store, index),
            offerId: offer.id,
            amountCents: Math.round(product.priceCents * amountSteps[index] / 100),
            currency: "BRL",
            observedAt,
            sourceReference: "seed-demo",
            sourceRecordId: `demo-${index + 1}`,
            conditions: condicao,
            availability,
          })
          .onConflictDoUpdate({
            target: [
              schema.priceObservations.offerId,
              schema.priceObservations.sourceReference,
              schema.priceObservations.sourceRecordId,
            ],
            set: { observedAt, conditions: condicao, availability },
          });
      }
    }
  }

  for (const guide of guides) {
    await db
      .insert(schema.guides)
      .values({
        id: idDemo("guia", guide.slug),
        title: guide.title,
        slug: guide.slug,
        summary: guide.summary,
        content: guide.content,
        status: "published",
        publishedAt,
      })
      .onConflictDoNothing({ target: schema.guides.slug });
  }

  const guideRows = await db.select().from(schema.guides);
  const guideIdBySlug = new Map(guideRows.map((row) => [row.slug, row.id]));

  for (const guide of guides) {
    const guideId = guideIdBySlug.get(guide.slug);
    if (!guideId) continue;

    for (let index = 0; index < guide.productSlugs.length; index += 1) {
      const productId = productIdBySlug.get(guide.productSlugs[index]);
      if (!productId) continue;

      await db
        .insert(schema.guideProducts)
        .values({
          id: idDemo("guia-produto", guide.slug, guide.productSlugs[index]),
          guideId,
          productId,
          position: index + 1,
          note: null,
        })
        .onConflictDoNothing({
          target: [schema.guideProducts.guideId, schema.guideProducts.productId],
        });
    }
  }
  await db.update(schema.guides).set({ featured: true }).where(sql`${schema.guides.slug} = 'monitores-para-programar' and ${schema.guides.status} = 'published' and not exists (select 1 from guides where featured)`);

  const [categoryCount] = await db
    .select({ value: count() })
    .from(schema.categories);
  const [productCount] = await db
    .select({ value: count() })
    .from(schema.products);
  const [variantCount] = await db
    .select({ value: count() })
    .from(schema.productVariants);
  const [storeCount] = await db.select({ value: count() }).from(schema.stores);
  const [offerCount] = await db.select({ value: count() }).from(schema.offers);
  const [observationCount] = await db
    .select({ value: count() })
    .from(schema.priceObservations);
  const [guideCount] = await db.select({ value: count() }).from(schema.guides);
  const [guideProductCount] = await db
    .select({ value: count() })
    .from(schema.guideProducts);

  const activeOffers = await db
    .select({ value: count() })
    .from(schema.offers)
    .where(eq(schema.offers.status, "active"));

  return {
    categories: categoryCount.value,
    products: productCount.value,
    productVariants: variantCount.value,
    stores: storeCount.value,
    offers: offerCount.value,
    activeOffers: activeOffers[0]?.value ?? 0,
    priceObservations: observationCount.value,
    guides: guideCount.value,
    guideProducts: guideProductCount.value,
  };
}
