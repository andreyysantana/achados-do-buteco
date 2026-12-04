import "server-only";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { iaGuard } from "../../db/schema";
import { falha } from "../contratos";

const horaMs = 3_600_000;
const diaMs = 24 * horaMs;
const pausaMs = 60_000;
const chave = eq(iaGuard.id, 1);
const janela = (agora: number, periodo: number) => new Date(Math.floor(agora / periodo) * periodo);
type Limites = { maxReqHora: number; maxReqDia: number; maxUnidadesHora: number };
type Reserva = { generation: string; teste: boolean };

export async function reservarIa(limites: Limites, unidades: number): Promise<Reserva> {
  try {
    return await db.transaction(async (tx) => {
      await tx.insert(iaGuard).values({ id: 1, hour: sql`clock_timestamp()`, day: sql`clock_timestamp()` }).onConflictDoNothing();
      const [atual] = await tx.select().from(iaGuard).where(chave).for("update");
      const { rows: [tempo] } = await tx.execute<{ agora_ms: string }>(sql`select (extract(epoch from clock_timestamp()) * 1000)::bigint as agora_ms`);
      const agora = Number(tempo.agora_ms);
      const hour = janela(agora, horaMs), day = janela(agora, diaMs);
      const hourlyRequests = +atual.hour === +hour ? atual.hourlyRequests : 0;
      const dailyRequests = +atual.day === +day ? atual.dailyRequests : 0;
      const hourlyUnits = +atual.hour === +hour ? atual.hourlyUnits : 0;
      if ((atual.openUntil && +atual.openUntil > agora) || hourlyRequests >= limites.maxReqHora || dailyRequests >= limites.maxReqDia ||
        hourlyUnits + unidades > limites.maxUnidadesHora) falha("INDISPONIVEL");
      // Após a pausa, uma única chamada sonda a recuperação. Se o processo cair,
      // a reserva da sonda expira automaticamente.
      const teste = atual.openUntil !== null;
      const generation = teste ? randomUUID() : atual.generation;
      await tx.update(iaGuard).set({ hour, day, hourlyRequests: hourlyRequests + 1, dailyRequests: dailyRequests + 1,
        hourlyUnits: hourlyUnits + unidades, generation, ...(teste && { openUntil: new Date(agora + pausaMs) }) }).where(chave);
      return { generation, teste };
    });
  } catch { falha("INDISPONIVEL"); }
}

export async function concluirIa(reserva: Reserva, sucesso: boolean) {
  try {
    await db.transaction(async (tx) => {
      const [atual] = await tx.select().from(iaGuard).where(chave).for("update");
      if (!atual || atual.generation !== reserva.generation) return;
      if (sucesso) {
        await tx.update(iaGuard).set({ failures: 0, openUntil: null, ...(reserva.teste && { generation: randomUUID() }) }).where(chave);
      } else {
        const failures = atual.failures + 1;
        await tx.update(iaGuard).set({ failures, ...((reserva.teste || failures >= 3) &&
          { openUntil: sql`clock_timestamp() + interval '60 seconds'`, generation: randomUUID() }) }).where(chave);
      }
    });
  } catch { falha("INDISPONIVEL"); }
}
