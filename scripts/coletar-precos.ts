import "dotenv/config";
import { setTimeout as esperar } from "node:timers/promises";
import { lerConfigPrecos } from "../src/modules/ia/config";

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || !["--continuo", "--limpar-importacoes"].includes(args[0]))) throw new Error("ARGUMENTO_INVALIDO");
  const continuo = args[0] === "--continuo";
  const soLimpeza = args[0] === "--limpar-importacoes";
  const config = soLimpeza ? null : lerConfigPrecos();
  const { pool } = await import("../src/db");
  const { rodarColeta } = await import("../src/modules/precos/coleta");
  const { limparImportacoes } = await import("../src/modules/importacao/retencao");
  const parada = new AbortController();
  const parar = () => parada.abort();
  process.once("SIGTERM", parar);
  process.once("SIGINT", parar);
  // O pg pode reportar queda de uma conexão ociosa fora do ciclo de coleta.
  pool.on("error", () => console.error(JSON.stringify({ evento: "precos:banco", codigo: "INDISPONIVEL" })));
  const aguardar = (ms: number) => esperar(ms, undefined, { signal: parada.signal }).catch((erro) => {
    if (!parada.signal.aborted) throw erro;
  });
  const limpar = async () => {
    do {
      try {
        const resultado = await limparImportacoes();
        console.info(JSON.stringify({ evento: "importacao:retencao", ...resultado }));
      } catch {
        console.error(JSON.stringify({ evento: "importacao:retencao", codigo: "INDISPONIVEL" }));
        if (!continuo) process.exitCode = 1;
      }
      if (!continuo || parada.signal.aborted) break;
      await aguardar(15 * 60_000);
    } while (!parada.signal.aborted);
  };
  const precos = async () => {
    if (!config) return;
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
      await aguardar(config.intervaloMinutos * 60_000);
    }
  };
  try {
    await Promise.all([precos(), ...(continuo || soLimpeza ? [limpar()] : [])]);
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
