import "server-only";
import { db, kvGet, kvSet } from "./db";
import type { Checkin } from "./readiness";
import { mergeCatalog, type Exercise } from "./exercises";
import { shoeRank, shoeUses } from "./shoe-types";
import { addDays, localDate } from "./dates";
import { DEFAULT_STRENGTH, type SportPause, type StrengthPrefs } from "./strength";
import { DEFAULT_WEEK, type CustomSport, type WeekTemplate } from "./sports";

// ---------- Check-in "¿cómo vienes?" ----------
export const getCheckin = (date: string) => kvGet<Checkin>(`checkin:${date}`);
export const saveCheckin = (date: string, c: Checkin) => kvSet(`checkin:${date}`, c);

// ---------- Pizarra del hybrid ----------
export interface BoardBlock { nombre: string; detalle: string; peso?: string | null }
export interface Board {
  partes?: import("./board").BoardPart[]; // estructura completa (partes → apartados → ejercicios)
  formato: string;          // "4 rondas", "EMOM 20'", "For time"...
  bloques: BoardBlock[];    // formato antiguo (se sigue leyendo)
  carrera_total_m: number | null;
  notas: string | null;
  tiempo_total: string | null;
  thumb: string | null;     // miniatura en data URL
  at: string;
}
export const getBoard = (activityId: number) => kvGet<Board>(`board:${activityId}`);
export const saveBoard = (activityId: number, b: Board) => kvSet(`board:${activityId}`, b);

export async function getBoards(ids: number[]): Promise<Map<number, Board>> {
  if (!ids.length) return new Map();
  const { data } = await db().from("kv").select("key,value").in("key", ids.map((id) => `board:${id}`));
  return new Map((data || []).map((r) => [Number(String(r.key).split(":")[1]), r.value as Board]));
}

// ---------- Zapatillas ----------
export interface Shoe { id: string; name: string; uso: string; start_km: number; since: string; retired?: boolean; retired_at?: string; /** Antiguo (un solo tipo); ahora se usa usos. */ tipo?: string; usos?: string[] }
export interface ShoeData { shoes: Shoe[]; defaults: Record<string, string>; assign: Record<string, string>; version?: number }

const EMPTY_SHOES: ShoeData = { shoes: [], defaults: {}, assign: {}, version: 2 };

export async function getShoes(): Promise<ShoeData> {
  return (await kvGet<ShoeData>("shoes")) ?? EMPTY_SHOES;
}
export const saveShoes = (d: ShoeData) => kvSet("shoes", d);

/**
 * Con qué zapatillas se hizo una actividad:
 * 1) las que eligió él a mano o recomendó el entrenador para esa sesión;
 * 2) si no, las que tocan por su uso (rodaje para correr, las de hybrid para el hybrid…);
 * 3) si no tienen tipo, las que tenía "por defecto" (ajuste antiguo).
 */
export function shoeFor(d: ShoeData, activity: { id: number; sport: string; local_date: string }): Shoe | null {
  const manual = d.assign[String(activity.id)];
  if (manual) return d.shoes.find((s) => s.id === manual) ?? null;
  const usable = d.shoes.filter((s) => s.since <= activity.local_date && (!s.retired || activity.local_date < (s.retired_at ?? "0000")));
  // Lo de antes de existir los tipos se queda como estaba (no cambian los km ya contados)
  if (activity.local_date >= SHOE_TYPES_SINCE) {
    const hit = usable
      .map((s) => ({ s, r: shoeRank(s, activity.sport) }))
      .filter((x): x is { s: Shoe; r: number } => x.r != null)
      .sort((a, b) => a.r - b.r || (a.s.since < b.s.since ? 1 : -1))[0];
    if (hit) return hit.s;
  }
  const legacy = d.shoes.find((s) => s.id === d.defaults[activity.sport]);
  if (!legacy || activity.local_date < legacy.since) return null;
  return activity.local_date < SHOE_TYPES_SINCE || !shoeUses(legacy).length ? legacy : null;
}

const SHOE_TYPES_SINCE = "2026-12-14";

export async function shoeKms(d: ShoeData): Promise<Map<string, number>> {
  const since = d.shoes.reduce((m, s) => (s.since < m ? s.since : m), "9999");
  const { data } = await db().from("activities").select("id,sport,local_date,distance_m").gte("local_date", since).in("sport", ["running", "hybrid", "crossfit"]);
  const km = new Map(d.shoes.map((s) => [s.id, s.start_km]));
  for (const a of (data || []) as { id: number; sport: string; local_date: string; distance_m: number | null }[]) {
    const s = shoeFor(d, a);
    if (s) km.set(s.id, (km.get(s.id) || 0) + Number(a.distance_m || 0) / 1000);
  }
  return km;
}

// ---------- Datos del atleta ----------
export interface Athlete {
  birth_date: string | null; sex: string | null; weight_kg: number | null; height_cm: number | null; max_hr: number | null;
  // De Garmin (se actualizan solos en cada sincronización)
  rest_hr?: number | null; lthr?: number | null; zones_method?: string | null; garmin_at?: string | null;
  // Dónde entrena (para el tiempo)
  home?: { name: string; lat: number; lon: number } | null;
}
export async function getAthlete(): Promise<Athlete> {
  return (await kvGet<Athlete>("athlete")) ?? { birth_date: null, sex: null, weight_kg: null, height_cm: null, max_hr: null, home: null };
}
export const saveAthlete = (a: Athlete) => kvSet("athlete", a);

export function ageOn(birth: string | null, today: string): number | null {
  if (!birth) return null;
  const [y, m, d] = birth.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

// ---------- Próximos eventos ----------
export interface RaceEvent { id: string; name: string; date: string; distance: string; goal: string | null; priority: "A" | "B" | "C"; place?: string | null; start?: string | null }

/** Lugar del evento: el que puso él o, si no, el que sale en el nombre ("10K de Huelva" → Huelva). */
export function eventPlace(e: RaceEvent): string | null {
  if (e.place?.trim()) return e.place.trim();
  const m = e.name.match(/\b(?:de|en)\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ-]+(?:\s+(?:(?:de|del)\s+(?:la\s+|los\s+|las\s+)?)?[A-ZÁÉÍÓÚÑ][\wáéíóúñ-]+)*)\s*$/);
  return m ? m[1] : null;
}



export async function getEvents(): Promise<RaceEvent[]> {
  const stored = await kvGet<RaceEvent[]>("events");
  return [...(stored ?? [])].sort((a, b) => a.date.localeCompare(b.date));
}

export async function saveEvents(events: RaceEvent[], today: string) {
  await kvSet("events", events);
  // El evento principal también va al perfil (lo usan el plan y el entrenador)
  const next = pickNextEvent(events, today);
  await db().from("profile").update({ race_name: next?.name ?? null, race_date: next?.date ?? null }).eq("id", 1);
}

export function pickNextEvent(events: RaceEvent[], today: string): RaceEvent | null {
  const up = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  return up.find((e) => e.priority === "A") ?? up[0] ?? null;
}

// Ejercicios propios añadidos desde la app (se suman al catálogo base)
export const getCustomExercises = async () => (await kvGet<Exercise[]>("exercises_custom")) ?? [];
export const saveCustomExercises = (list: Exercise[]) => kvSet("exercises_custom", list);
export const getCatalog = async () => mergeCatalog(await getCustomExercises());

// ---- Deportes propios, semana tipo y lo aprendido de "Cambiar tipo" ----
export const getCustomSports = async () => (await kvGet<CustomSport[]>("sports_custom")) ?? [];
export const saveCustomSports = (list: CustomSport[]) => kvSet("sports_custom", list);
export const getWeekTemplate = async () => (await kvGet<WeekTemplate>("week_template")) ?? DEFAULT_WEEK;
export const saveWeekTemplate = (t: WeekTemplate) => kvSet("week_template", t);
/** Fuerza y movilidad: cuántas sesiones quiere y qué material tiene. */
export const getStrengthPrefs = async (): Promise<StrengthPrefs> => ({ ...DEFAULT_STRENGTH, ...((await kvGet<Partial<StrengthPrefs>>("strength_prefs").catch(() => null)) ?? {}) });
/** Deportes en pausa (vacaciones, box cerrado…). Las que ya han terminado no cuentan. */
export const getPauses = async (): Promise<SportPause[]> => ((await kvGet<SportPause[]>("sport_pauses").catch(() => null)) ?? []).filter((p) => p.hasta >= addDays(localDate(), -7));
/** Pone o cambia la pausa de un deporte (y quita del plan lo pendiente de esas fechas); sin fecha de vuelta, la termina. */
export async function setPause(sport: string, desde: string, hasta: string | null): Promise<void> {
  const rest = (await getPauses()).filter((p) => p.sport !== sport);
  const on = !!hasta && hasta >= desde;
  await kvSet("sport_pauses", on ? [...rest, { sport, desde, hasta }] : rest);
  if (on) await db().from("planned_workouts").delete().eq("sport", sport).eq("status", "planned").is("activity_id", null).gte("date", desde < localDate() ? localDate() : desde).lte("date", hasta);
}
/** Tipo de Garmin → deporte que eligió él con "Cambiar tipo" (para reconocerlo solo la próxima vez). */
export const getSportOverrides = async () => (await kvGet<Record<string, string>>("sport_overrides")) ?? {};
export const saveSportOverrides = (o: Record<string, string>) => kvSet("sport_overrides", o);
