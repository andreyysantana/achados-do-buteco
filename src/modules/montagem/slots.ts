export type SlotMontagem = {
  chave: string;
  rotulo: string;
  categoriaSlug: string;
  obrigatorio: boolean;
  ordem: number;
};

export const SLOTS = [
  { chave: "cpu", rotulo: "CPU", categoriaSlug: "cpu", obrigatorio: true, ordem: 1 },
  { chave: "placa-mae", rotulo: "Placa-mãe", categoriaSlug: "placa-mae", obrigatorio: true, ordem: 2 },
  { chave: "memoria", rotulo: "Memória", categoriaSlug: "memoria", obrigatorio: true, ordem: 3 },
  { chave: "placa-de-video", rotulo: "Placa de vídeo", categoriaSlug: "placa-de-video", obrigatorio: true, ordem: 4 },
  { chave: "ssd", rotulo: "SSD", categoriaSlug: "ssd", obrigatorio: true, ordem: 5 },
  { chave: "fonte", rotulo: "Fonte", categoriaSlug: "fonte", obrigatorio: true, ordem: 6 },
  { chave: "gabinete", rotulo: "Gabinete", categoriaSlug: "gabinete", obrigatorio: true, ordem: 7 },
  { chave: "cooler", rotulo: "Cooler", categoriaSlug: "cooler", obrigatorio: false, ordem: 8 },
] as const satisfies readonly SlotMontagem[];

export type ChaveSlot = (typeof SLOTS)[number]["chave"];

export type SelecaoMontagem = Partial<Record<ChaveSlot, string>>;
