import { expect, it, vi } from "vitest";
import { editarProduto } from "@/modules/catalogo/comandos";
import { editarOferta } from "@/modules/ofertas/comandos";

vi.mock("@/db", () => ({ db: {} }));

const id = "1cdc2b9f-4ce8-4bb1-8cdf-b3939a134e55";
const produto = { categoriaId: id, titulo: "Produto", slug: "produto", recomendacao: "Recomendado", estado: "rascunho", variantes: [] };
const oferta = { varianteId: id, lojaId: id, anuncioRef: "A1", urlAfiliada: "https://loja.example/item", rotuloAfiliado: "Link" };

it("normaliza texto editorial e aceita apenas coleções dentro do contrato", () => {
  expect(editarProduto.parse({ ...produto, editorialSummary: " Resumo ", specs: { " Peso ": " 200 g " }, pros: [" Leve "], tags: [" acessorios "] }))
    .toMatchObject({ editorialSummary: "Resumo", specs: { Peso: "200 g" }, pros: ["Leve"], tags: ["acessorios"] });
  for (const campos of [
    { editorialSummary: " " }, { editorialSummary: "x".repeat(1001) }, { editorialSummary: "<b>HTML</b>" },
    { specs: { "Peso ": "30 g", Peso: "20 g" } }, { specs: { " ": "20 g" } },
    { specs: { ["x".repeat(61)]: "x" } }, { specs: { Peso: "x".repeat(201) } },
    { specs: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`spec${i}`, "x"])) },
    { pros: ["Bom", " bom "] }, { contras: ["x".repeat(241)] }, { checks: Array.from({ length: 13 }, (_, i) => `${i}`) },
    { tags: ["fora do slug"] }, { tags: ["tag", " tag "] }, { tags: ["x".repeat(41)] },
  ]) expect(editarProduto.safeParse({ ...produto, ...campos }).success).toBe(false);
});

it("aceita cupom manual com validade ISO e recusa telemetria, campos vazios e datas inválidas", () => {
  const data = "2027-03-10T18:00:00-03:00";
  expect(editarOferta.parse({ ...oferta, couponCode: "  TESTE10 ", couponNote: " Compra mínima ", couponExpiresAt: data }))
    .toMatchObject({ couponCode: "TESTE10", couponNote: "Compra mínima", couponExpiresAt: new Date("2027-03-10T21:00:00Z") });
  expect(editarOferta.safeParse({ ...oferta, id, versao: 1, couponExpiresAt: data }).success).toBe(true);
  for (const campos of [
    { couponCode: " " }, { couponCode: "x".repeat(81) }, { couponNote: " " }, { couponNote: "x".repeat(501) },
    { couponExpiresAt: data }, { couponCode: null, couponExpiresAt: data }, { couponCode: "TESTE", couponExpiresAt: "2027-03-10T18:00" },
    { availability: "in_stock" }, { installmentsMax: 3 }, { installmentCents: 100 }, { lastCheckedAt: data },
  ]) expect(editarOferta.safeParse({ ...oferta, ...campos }).success).toBe(false);
});
