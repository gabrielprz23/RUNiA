import "server-only";
import { db, kvGet, kvSet } from "./db";

// Cambios de base de datos que traen las versiones nuevas de la app.
// Se aplican solos (en la sincronización automática) gracias a la función runia_exec de schema.sql.
// Para añadir uno: pon uno nuevo al FINAL con el siguiente número. Que se pueda repetir sin romper nada
// ("if not exists"), por si acaso.
const MIGRATIONS: { id: number; sql: string }[] = [
  // { id: 1, sql: "alter table activities add column if not exists ejemplo text" },
];

export interface MigrationStatus { applied: number; pending: number; error: string | null; canRun: boolean }

export async function runMigrations(): Promise<MigrationStatus> {
  const done = (await kvGet<number>("db_version")) ?? 0;
  const pending = MIGRATIONS.filter((m) => m.id > done).sort((a, b) => a.id - b.id);
  // ¿Está instalada la función? (una llamada vacía no cambia nada)
  const probe = await db().rpc("runia_exec", { sql: "select 1" });
  const canRun = !probe.error;
  if (!pending.length) return { applied: 0, pending: 0, error: null, canRun };
  if (!canRun) return { applied: 0, pending: pending.length, error: probe.error?.message ?? null, canRun };
  let applied = 0;
  for (const m of pending) {
    const { error } = await db().rpc("runia_exec", { sql: m.sql });
    if (error) return { applied, pending: pending.length - applied, error: `Cambio ${m.id}: ${error.message}`, canRun };
    await kvSet("db_version", m.id);
    applied++;
  }
  return { applied, pending: 0, error: null, canRun };
}
