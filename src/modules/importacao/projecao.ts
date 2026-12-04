import { evidenciasParaIa, type CandidatoImportacaoV1 } from "../ia/contratos";

export const slugificar = (valor: string) => valor.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^a-z\d]+/g, "-").replace(/^-|-$/g, "");

export function projetarRascunho(candidato: CandidatoImportacaoV1) {
  const { fatos, sugestao } = candidato;
  const evidencias = new Map(evidenciasParaIa(candidato).map((e) => [e.id, e]));
  type Item = { valor: string; evidencias: string[] };
  const confere = (item: Item, campo: "texto" | "check" | "tag") => item.evidencias.some((id) => {
    const evidencia = evidencias.get(id);
    if (!evidencia) return false;
    const { texto } = evidencia;
    // Paráfrases continuam na proposta privada. No produto só entra projeção verificável.
    if (campo === "texto") return item.valor === texto;
    if (campo === "check") return evidencia.campo === "spec" && item.valor === `Conferir ${evidencia.chave}`;
    return [texto, ...(evidencia.campo === "spec" ? [evidencia.chave] : [])].some((s) => {
      const slug = slugificar(s);
      return slug === item.valor || slug.split("-").includes(item.valor);
    });
  });
  const lista = (itens: Item[] | null | undefined, campo: "texto" | "check" | "tag") =>
    itens?.filter((item) => confere(item, campo)).map(({ valor }) => valor);
  return {
    editorialSummary: sugestao?.resumoEditorial && confere(sugestao.resumoEditorial, "texto") ? sugestao.resumoEditorial.valor : fatos.descricao,
    specs: fatos.specs,
    pros: lista(sugestao?.pros, "texto"),
    contras: lista(sugestao?.contras, "texto"),
    checks: lista(sugestao?.checks, "check"),
    tags: lista(sugestao?.tags, "tag"),
  };
}
