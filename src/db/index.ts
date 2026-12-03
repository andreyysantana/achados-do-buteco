import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error("DATABASE_URL obrigatória. Configure a conexão PostgreSQL no ambiente do servidor.");
}

const globalForDb = globalThis as unknown as {
  pool?: Pool;
  poolSaude?: Pool;
};

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 3000,
  });

export function obterPoolSaude() {
  return globalForDb.poolSaude ??= new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 1500,
    statement_timeout: 1500,
    query_timeout: 2000,
    idleTimeoutMillis: 10000,
    allowExitOnIdle: true,
  }).on("error", () => { /* a próxima sondagem informa indisponibilidade, sem expor detalhes */ });
}

if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle(pool, { schema });
export type Transacao = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Banco = typeof db | Transacao;
export { pool, schema };
