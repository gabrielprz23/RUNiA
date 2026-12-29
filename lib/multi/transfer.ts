import "server-only";
import { createHash } from "node:crypto";
import { db } from "../db";

// Llevarse los datos de una copia antigua a la app común. Los dos lados usan esto: la copia lee y envía; la app común guarda.
// Al final se comparan fila a fila (huella de cada tabla) antes de dar nada por hecho.

export const MOVE_TABLES = ["profile", "activities", "wellness_daily", "planned_workouts", "messages", "kv"] as const;
export type MoveTable = (typeof MOVE_TABLES)[number];
type Row = Record<string, unknown>;
const ORDER: Record<MoveTable, string> = { profile: "id", activities: "id", wellness_daily: "date", planned_workouts: "id", messages: "id", kv: "key" };
const CONFLICT: Partial<Record<MoveTable, string>> = { profile: "user_id", activities: "user_id,id", wellness_daily: "user_id,date", planned_workouts: "id", kv: "user_id,key" };
/** Cosas de la copia que no valen en otro sitio: avisos del móvil de la app antigua, pases caducables y su propia marca. */
export const SKIP_KEYS = ["push_subs", "vapid", "garmin_token", "cron_seen", "db_version", "mudanza", "copia"];
export const MAX_BYTES = 2_500_000;

/** Filas a partir de una posición, sin pasarse de tamaño. next = null cuando no hay más. */
export async function readRows(table: MoveTable, from: number): Promise<{ rows: Row[]; next: number | null }> {
  const PAGE = table === "activities" || table === "kv" ? 40 : 200;
  const { data, error } = await db().from(table).select("*").order(ORDER[table]).range(from, from + PAGE - 1);
  if (error) throw new Error(error.message);
  const all = (data ?? []) as Row[], out: Row[] = [];
  let size = 0, used = 0;
  for (const r of all) {
    const s = Buffer.byteLength(JSON.stringify(r));
    if (out.length && size + s > MAX_BYTES) break;
    size += s; used++;
    if (table !== "kv" || !(SKIP_KEYS.includes(String(r.key)) || String(r.key).startsWith("intento:"))) out.push(r);
  }
  return { rows: out, next: used < all.length || all.length === PAGE ? from + used : null };
}

const clean = (table: MoveTable, r: Row): Row => { const { user_id: _u, ...x } = r; if (table === "messages") delete x.id; return x; };

export async function writeRows(table: MoveTable, rows: Row[], first: boolean): Promise<void> {
  // Los mensajes no tienen un identificador que se pueda repetir: si se reintenta, se empieza de cero
  if (table === "messages" && first) { const { error } = await db().from("messages").delete().gte("id", 0); if (error) throw new Error(error.message); }
  if (!rows.length) return;
  const list = rows.map((r) => clean(table, r)), opt = CONFLICT[table];
  const { error } = opt ? await db().from(table).upsert(list, { onConflict: opt }) : await db().from(table).insert(list);
  if (error) throw new Error(`${table}: ${error.message}`);
}

const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Row).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v;
/** Cuántas filas hay en cada tabla y una huella de todo su contenido. */
export async function fingerprint(): Promise<Record<MoveTable, { n: number; h: string }>> {
  const out = {} as Record<MoveTable, { n: number; h: string }>;
  for (const t of MOVE_TABLES) {
    const hs: string[] = [];
    for (let from: number | null = 0; from != null;) {
      const r: { rows: Row[]; next: number | null } = await readRows(t, from);
      for (const x of r.rows) hs.push(createHash("sha256").update(JSON.stringify(canon(clean(t, x)))).digest("hex"));
      from = r.next;
    }
    out[t] = { n: hs.length, h: createHash("sha256").update(hs.sort().join("")).digest("hex").slice(0, 24) };
  }
  return out;
}
