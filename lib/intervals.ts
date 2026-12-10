import "server-only";
import { db, kvGet, kvSet } from "./db";
import { addDays, localDate } from "./dates";
import { getAthlete } from "./kvdata";
import { stepsToIntervals, FORMAT_VARIANTS, type Step } from "./intervals-format";
import type { PlannedWorkout } from "./types";

// RUNiA → Intervals.icu → calendario de Garmin Connect → reloj.

const BASE = "https://intervals.icu/api/v1";
const env = () => ({ key: process.env.INTERVALS_API_KEY?.trim() || "", athlete: process.env.INTERVALS_ATHLETE_ID?.trim() || "" });
export const intervalsEnabled = () => { const e = env(); return !!(e.key && e.athlete); };

export interface SentInfo { eventId: number; hash: string; date: string; at: string }
type Index = Record<string, SentInfo>;
const INDEX_KEY = "intervals_index";
export const getSentIndex = async () => (await kvGet<Index>(INDEX_KEY)) ?? {};

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
  const { key, athlete } = env();
  const res = await fetch(`${BASE}/athlete/${encodeURIComponent(athlete)}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`API_KEY:${key}`).toString("base64")}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 404 && method === "DELETE") return null; // ya no existe
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 200);
    if (res.status === 401 || res.status === 403) throw new Error("Intervals.icu no acepta la clave: revisa INTERVALS_API_KEY e INTERVALS_ATHLETE_ID en Vercel");
    throw new Error(`Intervals.icu ${res.status}${text ? `: ${text}` : ""}`);
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

const pasosOf = (p: PlannedWorkout): Step[] => {
  const s = (p.target as { pasos?: Step[] } | null)?.pasos;
  return Array.isArray(s) ? s : [];
};

/** Qué sesiones se mandan al reloj: running con pasos, pendientes, de hoy en adelante. */
export const sendable = (p: PlannedWorkout, today: string) =>
  p.sport === "running" && (p.status === "planned" || p.status === "changed") && p.date >= today && pasosOf(p).length > 0;

function hashOf(p: PlannedWorkout, steps: Step[]) {
  let h = 0;
  for (const c of `v2|${p.date}|${p.slot}|${p.title}|${JSON.stringify(steps)}`) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return String(h);
}

function startTime(p: PlannedWorkout) {
  return `${p.date}T${p.slot === "tarde" ? "19:00:00" : p.slot === "manana" ? "08:00:00" : "09:00:00"}`;
}

type Ev = { id?: number; workout_doc?: { steps?: unknown[] } | null };
const stepCount = (ev: Ev | null) => (Array.isArray(ev?.workout_doc?.steps) ? ev!.workout_doc!.steps!.length : 0);

/**
 * Crea o actualiza la sesión en Intervals.icu y COMPRUEBA que ha convertido el texto en pasos de verdad
 * (si no, Garmin la recibe solo como nota). Si un formato no cuela, prueba el siguiente.
 */
async function pushOne(p: PlannedWorkout, maxHr: number, index: Index): Promise<SentInfo> {
  const steps = pasosOf(p);
  const preferred = (await kvGet<number>("intervals_format")) ?? 0;
  const order = [preferred, ...FORMAT_VARIANTS.map((_, i) => i).filter((i) => i !== preferred)];
  let last: Ev | null = null;
  for (const v of order) {
    const text = stepsToIntervals(steps, maxHr, FORMAT_VARIANTS[v]);
    if (!text) throw new Error("La sesión no tiene pasos");
    const body = { category: "WORKOUT", type: "Run", name: p.title.slice(0, 80), start_date_local: startTime(p), description: text, uid: `runia-${p.id}` };
    // Si ya existe, se ACTUALIZA esa misma sesión (así Garmin la sustituye en vez de duplicarla)
    const existing = last?.id ?? index[p.id]?.eventId;
    let ev: Ev | null = null;
    if (existing) {
      try { ev = (await call("PUT", `/events/${existing}`, body)) as Ev | null; }
      catch (e) { if (!/ 404/.test((e as Error).message)) throw e; }
    }
    if (!ev?.id) ev = (await call("POST", "/events", body)) as Ev | null;
    if (!ev?.id) throw new Error("Intervals.icu no ha devuelto el entreno creado");
    if (!stepCount(ev)) ev = ((await call("GET", `/events/${ev.id}`).catch(() => null)) as Ev | null) ?? ev;
    last = ev;
    await kvSet("intervals_debug", { at: new Date().toISOString(), variant: v, text, steps: stepCount(ev), keys: Object.keys(ev ?? {}), workout_doc: JSON.stringify(ev?.workout_doc ?? null).slice(0, 1500) }).catch(() => null);
    if (stepCount(ev) > 0) {
      if (v !== preferred) await kvSet("intervals_format", v);
      const info: SentInfo = { eventId: ev.id!, hash: hashOf(p, steps), date: p.date, at: new Date().toISOString() };
      index[p.id] = info;
      return info;
    }
  }
  if (last?.id) index[p.id] = { eventId: last.id, hash: "sin-pasos", date: p.date, at: new Date().toISOString() };
  throw new Error("Intervals.icu ha recibido la sesión pero no ha sabido convertirla en pasos");
}

/** Borra en Intervals.icu (y por tanto en Garmin) las copias de sesiones de RUNiA que no son la buena. */
async function removeDuplicates(index: Index): Promise<number> {
  const today = localDate();
  const list = (await call("GET", `/events?oldest=${today}&newest=${addDays(today, 30)}&category=WORKOUT`)) as { id: number; uid?: string | null }[] | null;
  let n = 0;
  for (const e of Array.isArray(list) ? list : []) {
    if (!e.uid?.startsWith("runia-")) continue; // lo que no es de RUNiA no se toca
    const planId = e.uid.slice(6);
    if (index[planId]?.eventId === e.id) continue;
    if (!index[planId]) continue; // aún no registrada: la sincronización la adopta o la quita
    await call("DELETE", `/events/${e.id}`);
    n++;
  }
  return n;
}

/** Manda una sesión concreta (botón "Enviar al reloj"). */
export async function sendWorkout(id: string): Promise<SentInfo> {
  if (!intervalsEnabled()) throw new Error("Falta conectar Intervals.icu (claves en Vercel)");
  const { data } = await db().from("planned_workouts").select("*").eq("id", id).maybeSingle();
  const p = data as PlannedWorkout | null;
  if (!p) throw new Error("Sesión no encontrada");
  if (!sendable(p, localDate())) throw new Error("Solo se mandan sesiones de running pendientes, de hoy en adelante, con pasos");
  const index = await getSentIndex();
  try {
    const info = await pushOne(p, (await getAthlete()).max_hr ?? 192, index);
    await removeDuplicates(index).catch(() => 0);
    return info;
  } finally {
    await kvSet(INDEX_KEY, index);
  }
}

/**
 * Pone al día Intervals.icu (y por tanto Garmin) con el plan de los próximos 13 días:
 * manda lo nuevo o cambiado y quita lo que ya no está en el plan. Solo llama a la API si hay cambios.
 */
export async function syncPlanToIntervals(): Promise<{ sent: number; removed: number; errors: string[] }> {
  const out = { sent: 0, removed: 0, errors: [] as string[] };
  if (!intervalsEnabled()) return out;
  const today = localDate();
  const { data } = await db().from("planned_workouts").select("*").gte("date", today).lte("date", addDays(today, 13));
  const all = (data || []) as PlannedWorkout[];
  const byId = new Map(all.map((p) => [p.id, p]));
  const plans = all.filter((p) => sendable(p, today));
  const maxHr = (await getAthlete()).max_hr ?? 192;
  const index = await getSentIndex();
  const before = JSON.stringify(index);

  const wanted = new Set<string>();
  for (const p of plans) {
    wanted.add(p.id);
    if (index[p.id]?.hash === hashOf(p, pasosOf(p))) continue;
    if (index[p.id]?.hash === "sin-pasos" && Date.now() - new Date(index[p.id].at).getTime() < 6 * 3600e3) continue; // no insistir cada 20 min
    try { await pushOne(p, maxHr, index); out.sent++; } catch (e) { out.errors.push((e as Error).message); }
  }
  for (const [id, info] of Object.entries(index)) {
    if (wanted.has(id)) continue;
    // pasadas o ya hechas: se quedan en Garmin como historial
    if (info.date < today || byId.get(id)?.status === "done") { delete index[id]; continue; }
    try { await call("DELETE", `/events/${info.eventId}`); delete index[id]; out.removed++; } catch (e) { out.errors.push((e as Error).message); }
  }
  try { out.removed += await removeDuplicates(index); } catch (e) { out.errors.push((e as Error).message); }
  if (JSON.stringify(index) !== before) await kvSet(INDEX_KEY, index);
  if (out.errors.length) await kvSet("intervals_last_error", { at: new Date().toISOString(), error: out.errors[0] });
  return out;
}
