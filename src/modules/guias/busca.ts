import { and, eq, sql } from "drizzle-orm";
import type { Banco } from "../../db";
import { guides } from "../../db/schema";
import { normalizarBusca, relevancia } from "../busca/sql";

export async function buscarGuias(banco: Banco, q: string) {
  const rank = relevancia(guides.title, q);
  const rows = await banco.select({ id: guides.id, titulo: guides.title, slug: guides.slug }).from(guides)
    .where(and(eq(guides.status, "published"), sql`${rank} < 3`)).orderBy(rank, normalizarBusca(guides.title), guides.id).limit(5);
  return rows.map((r) => ({ ...r, url: `/guias/${r.slug}` }));
}
