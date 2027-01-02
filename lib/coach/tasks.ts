import "server-only";
import { db, kvGet, kvSet } from "../db";
import { later } from "../user";
import { sendPush } from "../push";
import { getBoard, saveBoard, type Board } from "../kvdata";
import { runMeters, type BoardPart } from "../board";
import { readBoardParts } from "./board";
import { analyzeActivity } from "./analyze";

/**
 * Leer la pizarra y analizar se hacen en el servidor, no en el móvil: se puede salir de la app o bloquear la pantalla.
 * Cada actividad tiene como mucho un trabajo en marcha (kv `tarea:ID`). Si el servidor lo deja a medias, lo retoma
 * la sincronización (resumeTasks). Si quien la subió sigue mirando, revisa lo leído; si no, se guarda y se analiza solo.
 */
export interface Task {
  estado: "leyendo" | "leida" | "analizando" | "error";
  tipo: "pizarra" | "analisis";
  at: string; intentos: number;
  partes?: BoardPart[]; notas?: string | null; thumb?: string | null; error?: string;
}
type Image = { mimeType: string; base64: string };
const MAX = 3, STALE = 6 * 60_000, GONE = 15_000, GONE_REVIEWING = 3 * 60_000;
const K = (id: number) => `tarea:${id}`, PHOTO = (id: number) => `foto:${id}`, SEEN = (id: number) => `tarea_vista:${id}`;
const now = () => new Date().toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const getTask = (id: number) => kvGet<Task>(K(id));
export const clearTask = async (id: number) => { await db().from("kv").delete().in("key", [K(id), PHOTO(id), SEEN(id)]); };
const put = (id: number, t: Omit<Task, "at">) => kvSet(K(id), { ...t, at: now() });

/** La pantalla pregunta cada pocos segundos: así se sabe si sigue delante. */
export async function watchTask(id: number): Promise<Task | null> {
  const t = await getTask(id);
  if (t) await kvSet(SEEN(id), { at: Date.now(), revisando: t.estado === "leida" }).catch(() => null);
  return t;
}
async function gone(id: number): Promise<boolean> {
  const v = await kvGet<{ at: number; revisando: boolean }>(SEEN(id));
  return !v || Date.now() - v.at > (v.revisando ? GONE_REVIEWING : GONE);
}

export const boardFrom = (partes: BoardPart[], notas: string | null, thumb: string | null, tiempo_total: string | null = null): Board => ({
  partes, formato: partes.map((p) => p.nombre).filter(Boolean).join(" + ") || "Entreno", bloques: [], carrera_total_m: runMeters(partes), notas, tiempo_total, thumb, at: now(),
});

export async function startBoard(id: number, image: Image, thumb: string | null) {
  await kvSet(PHOTO(id), { ...image, thumb });
  await kvSet(SEEN(id), { at: Date.now(), revisando: false });
  await put(id, { estado: "leyendo", tipo: "pizarra", intentos: 1 });
  await later(() => runBoard(id));
}
export async function startAnalysis(id: number) {
  await kvSet(SEEN(id), { at: Date.now(), revisando: false });
  await put(id, { estado: "analizando", tipo: "analisis", intentos: 1 });
  await later(() => runAnalysis(id, false));
}

async function runBoard(id: number) {
  const t = await getTask(id), photo = await kvGet<Image & { thumb: string | null }>(PHOTO(id));
  if (!t || !photo) return;
  try {
    const r = await readBoardParts({ mimeType: photo.mimeType, base64: photo.base64 });
    if (!r.partes.length) return fail(id, { ...t, intentos: MAX }, "No se distingue ningún ejercicio en la foto. Prueba con otra o escríbela a mano.");
    if ((await getTask(id))?.at !== t.at) return; // ha subido otra foto o la ha descartado
    await put(id, { estado: "leida", tipo: "pizarra", intentos: 1, partes: r.partes, notas: r.notas, thumb: photo.thumb });
    await db().from("kv").delete().eq("key", PHOTO(id));
  } catch (e) {
    return fail(id, t, (e as Error).message);
  }
  // Un rato de margen para que la revise. Si no está delante, sigue sin él
  for (let i = 0; i < 12; i++) {
    await sleep(5000);
    if ((await getTask(id))?.estado !== "leida") return;
    if (await gone(id)) return finishAlone(id);
  }
}

/** Se ha ido sin revisar: se guarda tal cual se leyó y se analiza. Siempre se puede editar después. */
async function finishAlone(id: number) {
  const t = await getTask(id);
  if (t?.estado !== "leida" || !t.partes?.length) return;
  await saveBoard(id, boardFrom(t.partes, t.notas ?? null, t.thumb ?? null));
  await put(id, { estado: "analizando", tipo: "analisis", intentos: 1 });
  await runAnalysis(id, true);
}

async function runAnalysis(id: number, alone: boolean) {
  const t = await getTask(id);
  if (!t) return;
  try {
    const a = await analyzeActivity(id);
    const same = (await getTask(id))?.at === t.at, left = await gone(id);
    if (!same) return; // ha guardado otra pizarra mientras tanto: manda la nueva
    await clearTask(id);
    if (left) await sendPush("Análisis de tu entreno", `${alone ? "Pizarra leída y guardada. " : ""}${a.mensaje || a.resumen}`, `/actividades/${id}`).catch(() => 0);
  } catch (e) {
    await fail(id, t, (e as Error).message);
  }
}

async function fail(id: number, t: Task, error: string) {
  if ((await getTask(id))?.at !== t.at) return;
  console.error("[tarea]", id, t.tipo, error);
  await put(id, { ...t, estado: "error", error });
  if (t.intentos < MAX) return;
  await db().from("kv").delete().eq("key", PHOTO(id));
  if (await gone(id)) await sendPush(t.tipo === "pizarra" ? "Pizarra sin leer" : "Análisis pendiente", t.tipo === "pizarra" ? "No he podido leer la foto. Entra y prueba otra vez." : "No he podido analizar el entreno. Entra y prueba otra vez.", `/actividades/${id}`).catch(() => 0);
}

/** En cada sincronización: lo que se quedó a medias o falló se vuelve a intentar. */
export async function resumeTasks(): Promise<number> {
  const { data } = await db().from("kv").select("key,value").like("key", "tarea:%").limit(20);
  let n = 0;
  for (const row of (data || []) as { key: string; value: Task }[]) {
    const id = Number(row.key.split(":")[1]), t = row.value, old = Date.now() - Date.parse(t.at);
    if (old > 2 * 86_400_000) { await clearTask(id); continue; }
    if (n >= 2) break;
    if (t.estado === "leida") { if (await gone(id)) { await finishAlone(id); n++; } continue; }
    if (t.estado === "error" ? t.intentos >= MAX : old < STALE) continue;
    if (t.intentos >= MAX) { await fail(id, t, t.error ?? "Ha tardado demasiado."); continue; }
    await put(id, { ...t, estado: t.tipo === "pizarra" ? "leyendo" : "analizando", intentos: t.intentos + 1, error: undefined });
    await (t.tipo === "pizarra" ? runBoard(id) : runAnalysis(id, !!(await getBoard(id))));
    n++;
  }
  return n;
}
