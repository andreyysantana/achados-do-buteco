// Contrato publico do nucleo Mercado Livre (consumido pelo Pixel e pelo admin).
// Nenhum campo carrega segredo, token ou dado de afiliado.

export type DadosML = {
  title?: string | null;
  price?: number | null;
  originalPrice?: number | null;
  discountPercent?: number | null;
  image?: string | null;
  images?: string[] | null;
  description?: string | null;
  productUrl?: string | null;
  catalogId?: string | null;
};

export type StatusContaML = {
  conectado: boolean;
  mlUserId: string | null;
  nickname: string | null;
  escopo: string | null;
  accessExpiraEm: string | null;
  refreshExpiraEm: string | null;
  atualizadoEm: string | null;
  precisaReconectar: boolean;
};

export const CONTA_ML_VAZIA: StatusContaML = {
  conectado: false,
  mlUserId: null,
  nickname: null,
  escopo: null,
  accessExpiraEm: null,
  refreshExpiraEm: null,
  atualizadoEm: null,
  precisaReconectar: false,
};
