import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { extrairPagina } from "@/modules/importacao/extrator";
import { resolverReferenciaColeta } from "@/modules/importacao/url";

vi.mock("server-only", () => ({}));

const url = "https://loja.example/item?variante=preta";
const politica = { isActive: true, allowedHosts: ["loja.example"], perfil: { hosts: ["loja.example"] } };
const contexto = { url, resolverUrl: (ref: string) => resolverReferenciaColeta(ref, url, politica) };
const fixture = (nome: string) => readFileSync(new URL(`./fixtures/importacao/${nome}.html`, import.meta.url), "utf8");
const ld = (valor: unknown) => `<script type="application/ld+json">${JSON.stringify(valor)}</script>`;

describe("extração editorial e comercial", () => {
  it("combina Product/Offer em @graph e descrição OG, sem cupom nem condição inferida", () => {
    expect(extrairPagina(fixture("produto"), contexto)).toEqual({
      fatos: { titulo: "Teclado 60 Preto", descricao: "Teclado com cabo removível.", sku: "TECLADO-P", specs: { Largura: "30 cm" },
        oferta: { preco: { moeda: "BRL", centavos: 21990 }, disponibilidade: "in_stock", vendedor: "Loja Oficial" } },
      evidencias: [{ id: "e1", campo: "titulo", texto: "Teclado 60 Preto" },
        { id: "e2", campo: "descricao", texto: "Teclado com cabo removível." },
        { id: "e3", campo: "spec", chave: "Largura", texto: "30 cm" }],
    });
  });

  it("usa OG sozinho sem inventar descrição, moeda, oferta ou preço", () => {
    expect(extrairPagina(fixture("og"), contexto)).toEqual({ fatos: { titulo: "Mouse sem fio" },
      evidencias: [{ id: "e1", campo: "titulo", texto: "Mouse sem fio" }] });
  });

  it("não extrai preço agregado, moeda não declarada nem ofertas de vendedores ambíguos", () => {
    for (const offers of [{ "@type": "AggregateOffer", lowPrice: 1, priceCurrency: "BRL" },
      [{ "@type": "Offer", price: 1, priceCurrency: "BRL" }, { "@type": "Offer", price: 2, priceCurrency: "BRL" }],
      { "@type": "Offer", price: 1 }, { "@type": "Offer", price: 1, priceCurrency: "USD" }]) {
      expect(extrairPagina(ld({ "@type": "Product", name: "Teclado", offers }), contexto).fatos.oferta?.preco).toBeUndefined();
    }
  });

  it("preserva indisponibilidade explícita mesmo sem preço", () => {
    const html = ld({ "@type": "Product", offers: { "@type": "Offer", availability: "https://schema.org/OutOfStock" } });
    expect(extrairPagina(html, contexto)).toEqual({ fatos: { oferta: { disponibilidade: "out_of_stock" } }, evidencias: [] });
  });

  it("rejeita ausência total de evidência e variantes sem identidade inequívoca", () => {
    expect(() => extrairPagina("<title>Não é evidência</title>", contexto)).toThrow("REGRA_INVALIDA");
    expect(() => extrairPagina(fixture("og") + ld([{"@type":"Product", name:"Preto"}, {"@type":"Product", name:"Branco"}]), contexto))
      .toThrow("REGRA_INVALIDA");
    expect(() => extrairPagina(fixture("og").replace("</head>", '<meta property="og:title" content="Outro produto"></head>'), contexto))
      .toThrow("REGRA_INVALIDA");
  });
});
