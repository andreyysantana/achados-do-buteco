import "dotenv/config";
import { setTimeout as esperar } from "node:timers/promises";
import { lerConfigPrecos } from "../src/modules/ia/config";

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--continuo")) throw new Error("ARGUMENTO_INVALIDO");
  const config = lerConfigPrecos();
  const { pool } = await import("../src/db");
  const { rodarColeta } = await import("../src/modules/precos/coleta");
  const parada = new AbortController();
  const parar = () => parada.abort();
  process.once("SIGTERM", parar);
  process.once("SIGINT", parar);
  // O pg pode reportar queda de uma conexão ociosa fora do ciclo de coleta.
  pool.on("error", () => console.error(JSON.stringify({ evento: "precos:banco", codigo: "INDISPONIVEL" })));
  try {
    while (!parada.signal.aborted) {
      try {
        const resultado = await rodarColeta(config, () => !parada.signal.aborted);
        console.info(JSON.stringify({ evento: "precos:rodada", ...resultado }));
        if (!args.length && (resultado.estado === "interrompida" || ("falha" in resultado && resultado.falha))) process.exitCode = 1;
      } catch {
        console.error(JSON.stringify({ evento: "precos:rodada", codigo: "INDISPONIVEL" }));
        if (!args.length) process.exitCode = 1;
      }
      if (!args.length || parada.signal.aborted) break;
      await esperar(config.intervaloMinutos * 60_000, undefined, { signal: parada.signal }).catch((erro) => {
        if (!parada.signal.aborted) throw erro;
      });
    }
  } finally {
    process.removeListener("SIGTERM", parar);
    process.removeListener("SIGINT", parar);
    await pool.end();
  }
}

main().catch(() => {
  console.error(JSON.stringify({ evento: "precos:inicializacao", codigo: "CONFIGURACAO_INVALIDA" }));
  process.exitCode = 1;
});
