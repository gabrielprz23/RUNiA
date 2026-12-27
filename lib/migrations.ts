import "server-only";
import { adminDb } from "./db";
import { MULTI_SQL } from "./multi/schema";
import { isOldCopy } from "./multi/moved";

// Cambios de base de datos que traen las versiones nuevas. Se aplican solos, una vez, con la función runia_exec de schema.sql.
// Para añadir uno: pon uno nuevo al FINAL con el siguiente número, y que se pueda repetir sin romper nada ("if not exists").
// Ojo: las tablas de datos están en el esquema "runia" y las vistas de "public" se crean con "select *":
// al añadir una columna hay que volver a crear su vista.
const MIGRATIONS: { id: number; sql: string }[] = [
  // { id: 2, sql: "…" },
];

export interface MigrationStatus { applied: number; pending: number; error: string | null; canRun: boolean }
const exec = async (sql: string) => (await adminDb().rpc("runia_exec", { sql })).error?.message ?? null;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let ready = false;
/** ¿Está ya la base de datos preparada para varias personas? Si no, la prepara (una sola vez, todo o nada). */
export async function ensureShared(): Promise<{ ok: boolean; error: string | null }> {
  if (ready || isOldCopy()) return { ok: true, error: null };
  const there = async () => !(await adminDb().from("cuentas").select("id").limit(1)).error;
  if (await there()) { ready = true; return { ok: true, error: null }; }
  if (process.env.VERCEL_ENV === "preview") return { ok: false, error: "Versión de prueba: aquí no se toca la base de datos." };
  const error = await exec(MULTI_SQL);
  if (error) return { ok: false, error };
  for (let i = 0; i < 12; i++) { await wait(500); if (await there()) { ready = true; return { ok: true, error: null }; } }
  return { ok: false, error: "La base de datos ya está lista, pero tarda en responder. Vuelve a abrir la app en un minuto." };
}

export async function runMigrations(): Promise<MigrationStatus> {
  const canRun = !(await exec("select 1"));
  if (isOldCopy()) return { applied: 0, pending: 0, error: null, canRun };
  const shared = await ensureShared();
  if (!shared.ok) return { applied: 0, pending: 1, error: shared.error, canRun };
  const { data } = await adminDb().from("ajustes_app").select("valor").eq("clave", "db_version").maybeSingle();
  const done = Number(data?.valor ?? 1), pending = MIGRATIONS.filter((m) => m.id > done).sort((a, b) => a.id - b.id);
  let applied = 0;
  for (const m of pending) {
    const error = await exec(m.sql);
    if (error) return { applied, pending: pending.length - applied, error: `Cambio ${m.id}: ${error}`, canRun };
    await adminDb().from("ajustes_app").upsert({ clave: "db_version", valor: m.id });
    applied++;
  }
  return { applied, pending: 0, error: null, canRun };
}
