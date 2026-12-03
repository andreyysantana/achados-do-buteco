import "dotenv/config";
import { pool } from "../src/db";
import { seedDemo } from "../src/db/seed-demo";

seedDemo().then((counts) => console.log(JSON.stringify(counts, null, 2))).catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha no seed.");
  process.exitCode = 1;
}).finally(() => pool.end());
