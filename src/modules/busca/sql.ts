import { sql, type SQLWrapper } from "drizzle-orm";

// NFD e remoção das marcas diacríticas comuns em português, sem extensões no banco.
export const normalizarBusca = (s: SQLWrapper | string) => sql`regexp_replace(lower(normalize(${s}, NFD)), ${"[\u0300-\u036f]"}, '', 'g')`;

export function relevancia(campo: SQLWrapper, q: string) {
  const texto = normalizarBusca(campo);
  const termo = normalizarBusca(q);
  // strpos trata %, _ e barras literalmente (sem semântica LIKE).
  return sql<number>`case when ${termo} = '' then 3 when ${texto} = ${termo} then 0
    when strpos(${texto}, ${termo}) = 1 then 1 when strpos(${texto}, ${termo}) > 1 then 2 else 3 end`;
}
