import "server-only";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { adminDb, db, kvGet, kvSet } from "./db";
import { localDate, localHour } from "./dates";
import { currentAccount } from "./user";
import { MOVE_TABLES, type MoveTable, readRows, SKIP_KEYS, writeRows } from "./multi/transfer";

// Copia de seguridad de cada persona: un archivo comprimido por semana en el almacén privado de Supabase ("copias"),
// fuera de las tablas. Cada una va por su lado (se hace como esa persona, así que solo ve lo suyo).
const BUCKET = "copias", KEEP = 8, DAY = 864e5;
const zip = promisify(gzip), unzip = promisify(gunzip);
type Row = Record<string, unknown>;
interface File { v: 1; fecha: string; cuenta: { id: string; email: string | null; nombre: string | null }; tablas: Record<MoveTable, Row[]>; claves: Row | null }
export interface BackupState { at: string; ok: boolean; error?: string; kb?: number; filas?: number }

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const store = () => adminDb().storage.from(BUCKET);
const isName = (s: string) => /^\d{4}-\d{2}-\d{2}(-antes)?\.json\.gz$/.test(s);

async function download(path: string): Promise<Buffer> {
  const { data, error } = await store().download(path);
  if (error || !data) throw new Error(error?.message ?? "No se ha podido leer la copia");
  return Buffer.from(await data.arrayBuffer());
}

/** Las copias de una persona, de la más nueva a la más vieja. */
export async function listBackups(id: string): Promise<{ name: string; kb: number }[]> {
  const { data, error } = await store().list(id, { limit: 100 });
  if (error) { if (/not found/i.test(error.message)) return []; throw new Error(error.message); }
  return (data ?? []).filter((f) => isName(f.name)).map((f) => ({ name: f.name, kb: Math.round(Number(f.metadata?.size ?? 0) / 1024) })).sort((a, b) => (a.name < b.name ? 1 : -1));
}

/** Guarda todo lo de la persona actual, lo vuelve a leer para comprobarlo y borra las copias más viejas. */
export async function makeBackup(suffix = ""): Promise<BackupState> {
  const a = await currentAccount(), tablas = {} as File["tablas"];
  for (const t of MOVE_TABLES) {
    tablas[t] = [];
    for (let from: number | null = 0; from != null;) { const r: { rows: Row[]; next: number | null } = await readRows(t, from); tablas[t].push(...r.rows); from = r.next; }
  }
  const claves = await db().from("claves").select("cifrado").maybeSingle(); // ya van cifradas
  if (claves.error) throw new Error(claves.error.message);
  const file: File = { v: 1, fecha: new Date().toISOString(), cuenta: { id: a.id, email: a.email, nombre: a.nombre }, tablas, claves: claves.data };
  const body = await zip(Buffer.from(JSON.stringify(file)), { level: 6 }), path = `${a.id}/${localDate()}${suffix}.json.gz`;
  const put = () => store().upload(path, body, { contentType: "application/gzip", upsert: true });
  let up = await put();
  if (up.error) {
    const made = await adminDb().storage.createBucket(BUCKET, { public: false });
    if (made.error && !/exist/i.test(made.error.message)) throw new Error(made.error.message);
    up = await put();
    if (up.error) throw new Error(up.error.message);
  }
  if (sha(await download(path)) !== sha(body)) throw new Error("La copia guardada no coincide");
  const old = (await listBackups(a.id)).slice(KEEP).map((f) => `${a.id}/${f.name}`);
  if (old.length) await store().remove(old);
  const state: BackupState = { at: file.fecha, ok: true, kb: Math.round(body.length / 1024), filas: MOVE_TABLES.reduce((n, t) => n + tablas[t].length, 0) };
  if (!suffix) await kvSet("copia", state);
  return state;
}

/** Desde la sincronización: una por semana y de madrugada. Si falla, se reintenta al día siguiente. */
export async function weeklyBackup(now = new Date()): Promise<void> {
  const last = await kvGet<BackupState>("copia"), age = last ? now.getTime() - Date.parse(last.at) : Infinity;
  if (last?.ok ? age < 6.5 * DAY || (age < 8 * DAY && localHour(now) >= 6) : age < DAY) return;
  try { await makeBackup(); } catch (e) { await kvSet("copia", { at: now.toISOString(), ok: false, error: (e as Error).message.slice(0, 200) } satisfies BackupState); throw e; }
}

/** Deja lo de la persona actual como estaba en esa copia. Antes guarda cómo está ahora ("-antes"), por si hay que volver. */
export async function restoreBackup(name: string): Promise<number> {
  const a = await currentAccount();
  if (!isName(name)) throw new Error("Copia no válida");
  const file = JSON.parse((await unzip(await download(`${a.id}/${name}`))).toString()) as File;
  if (file.v !== 1 || file.cuenta.id !== a.id || MOVE_TABLES.some((t) => !Array.isArray(file.tablas[t]))) throw new Error("La copia no es de esta persona o está incompleta");
  await makeBackup("-antes");
  // Se vacía en orden (las sesiones apuntan a las actividades) y se vuelve a llenar por partes
  const wipe = async (t: MoveTable, col: string) => {
    let q = db().from(t).delete().not(col, "is", null);
    if (t === "kv") q = q.not("key", "in", `(${SKIP_KEYS.join(",")})`);
    const { error } = await q;
    if (error) throw new Error(`${t}: ${error.message}`);
  };
  await wipe("planned_workouts", "id"); await wipe("activities", "id"); await wipe("wellness_daily", "date"); await wipe("messages", "id"); await wipe("kv", "key");
  for (const t of MOVE_TABLES) {
    const rows = file.tablas[t];
    for (let i = 0; i < rows.length || i === 0; i += 40) await writeRows(t, rows.slice(i, i + 40), i === 0);
  }
  if (file.claves?.cifrado && !(await db().from("claves").select("cifrado").maybeSingle()).data) await db().from("claves").insert({ cifrado: file.claves.cifrado });
  return MOVE_TABLES.reduce((n, t) => n + file.tablas[t].length, 0);
}
