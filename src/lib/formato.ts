const formatoMoeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const formatoData = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const formatoDataCurta = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "short",
});

export function moeda(centavos: number | null | undefined): string {
  if (centavos === null || centavos === undefined) return "-";
  return formatoMoeda.format(centavos / 100);
}

export function data(iso: string | null | undefined): string {
  if (!iso) return "-";
  const valor = new Date(iso);
  return Number.isNaN(valor.getTime()) ? "-" : formatoData.format(valor);
}

export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return "-";
  const valor = new Date(iso);
  return Number.isNaN(valor.getTime()) ? "-" : formatoDataCurta.format(valor);
}

export function dataHora(iso: string | null | undefined): string {
  if (!iso) return "-";
  const valor = new Date(iso);
  if (Number.isNaN(valor.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(valor);
}

export function rotuloCondicao(condicao: string | null | undefined): string {
  if (!condicao) return "condição não informada";
  const mapa: Record<string, string> = {
    "demo-pix": "à vista no Pix (demonstração)",
    pix: "à vista no Pix",
    boleto: "boleto",
  };
  return mapa[condicao] ?? condicao;
}

export function plural(
  quantidade: number,
  singular: string,
  pluralForma: string,
): string {
  return quantidade === 1 ? singular : pluralForma;
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "";
  return `${primeira}${ultima}`.toUpperCase();
}

// Converte texto digitado em reais ("1.234,56") para centavos inteiros.
export function centavosDeTexto(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const valor = Number(limpo);
  if (!Number.isFinite(valor) || valor <= 0) return null;
  return Math.round(valor * 100);
}

// Formata centavos inteiros para edição em reais ("1234,56").
export function textoDeCentavos(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

export function formatarTagExibicao(tag: string): string {
  const texto = tag.replace(/[-_]+/g, " ").trim();
  if (!texto) return tag;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
