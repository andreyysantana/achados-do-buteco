import { isIP } from "node:net";

// Hosts exatos usados na coleta publica. O redirecionamento de
// mercadolivre.com/sec/ termina em www.mercadolivre.com.br.
export const ML_HOSTS: readonly string[] = [
  "mercadolivre.com",
  "www.mercadolivre.com",
  "mercadolivre.com.br",
  "www.mercadolivre.com.br",
  "produto.mercadolivre.com.br",
  "lista.mercadolivre.com.br",
  "perguntas.mercadolivre.com.br",
  "mercadolibre.com",
  "www.mercadolibre.com",
];

const dominiosMl = /(?:^|\.)(?:mercadolivre\.com|mercadolivre\.com\.br|mercadolibre\.com)$/i;

export function hostMl(hostname: string) {
  const host = hostname.toLowerCase();
  if (!host || isIP(host) || host.includes(":") || host.includes("%")) return false;
  return dominiosMl.test(host);
}

// Aceita apenas URLs HTTPS canonicas no dominio do Mercado Livre.
export function urlMlValida(valor: unknown): string | null {
  if (typeof valor !== "string" || valor.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(valor)) return null;
  try {
    const url = new URL(valor);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (!hostMl(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function politicaMl() {
  return { isActive: true, allowedHosts: ML_HOSTS, perfil: { hosts: ML_HOSTS, removerTracking: [] } } as const;
}
