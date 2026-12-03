import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const connectionString = process.env.DATABASE_URL?.trim();
if (process.argv.includes("migrate") && !connectionString) {
  throw new Error("DATABASE_URL obrigatória para executar as migrações.");
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  ...(connectionString && { dbCredentials: { url: connectionString } }),
  strict: true,
  verbose: true,
});
