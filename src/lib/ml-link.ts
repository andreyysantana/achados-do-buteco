// Utilitário client-safe para lidar com links do Mercado Livre.
// Não faz rede: apenas interpreta o que o usuário colou no Hub de Afiliados.

const hostsMl = /(?:^|\.)(?:mercadolivre\.com|mercadolivre\.com\.br|mercadolibre\.com)$/i;

export type LinkMercadoLivre = {
  urlAfiliada: string | null;
  anuncioRef: string | null;
  pareceAfiliado: boolean;
};

function urlHttps(valor: string): URL | null {
  try {
    const url = new URL(valor.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!hostsMl.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

// Extrai o id do anúncio (MLB123.../MLB-123...) quando presente no próprio link
// ou em parâmetros comuns (ex.: redirect do Hub de Afiliados).
export function extrairMlb(texto: string): string | null {
  const alvo = decodeURIComponent(texto);
  const direto = /\/(?:p\/)?MLB-?(\d{6,20})(?:[/?#-]|$)/i.exec(alvo);
  if (direto) return `MLB${direto[1]}`;
  const param = /[?&](?:item_id|itemId|product_id|productId|id)=MLB-?(\d{6,20})/i.exec(alvo);
  if (param) return `MLB${param[1]}`;
  return null;
}

// Um link de afiliado do ML costuma ser curto (/sec/...) ou carregar marcadores
// de tracking. Nesses casos, ele é o destino de compra (urlAfiliada), mas pode
// não conter o id do anúncio — por isso o usuário pode colar o link do produto.
export function interpretarLinkMercadoLivre(entrada: string): LinkMercadoLivre {
  const url = urlHttps(entrada);
  if (!url) return { urlAfiliada: null, anuncioRef: null, pareceAfiliado: false };
  const pareceAfiliado = /\/(?:sec|afiliados)\//i.test(url.pathname) ||
    /(?:matt_tool|matt_word|forceInApp|utm_source=affiliates)/i.test(url.search);
  return {
    urlAfiliada: pareceAfiliado ? url.href : null,
    anuncioRef: extrairMlb(url.href),
    pareceAfiliado,
  };
}

export function ehHostMercadoLivre(valor: string): boolean {
  return urlHttps(valor) !== null;
}
