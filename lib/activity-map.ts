import { localDate, localHour, weekdayIndex } from "./dates";
import type { Sport } from "./types";
import { DEFAULT_WEEK, sportFromGarmin, type CustomSport, type WeekTemplate } from "./sports";

type Obj = Record<string, unknown>;

const FEEL_LABELS: Record<number, string> = { 0: "Muy mal", 25: "Mal", 50: "Normal", 75: "Bien", 100: "Muy bien" };

function num(o: Obj | undefined, ...keys: string[]): number | null {
  if (!o) return null;
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

export function startIso(item: Obj): string | null {
  const ts = num(item, "beginTimestamp", "startTimeInSeconds");
  if (ts) return new Date(ts > 1e12 ? ts : ts * 1000).toISOString();
  const gmt = item.startTimeGMT;
  if (typeof gmt === "string" && gmt) return new Date(gmt.replace(" ", "T") + (gmt.endsWith("Z") ? "" : "Z")).toISOString();
  const local = item.startTimeLocal;
  if (typeof local === "string" && local) return new Date(local.replace(" ", "T")).toISOString();
  return null;
}

export function typeKeyOf(item: Obj | null | undefined): string | null {
  if (!item) return null;
  const t = item.activityType ?? item.activityTypeDTO;
  if (t && typeof t === "object") {
    const k = (t as Obj).typeKey;
    if (typeof k === "string" && k) return k;
  }
  if (typeof item.activityType === "string" && item.activityType) return item.activityType;
  return null;
}

/** Tipo de Garmin de una actividad guardada (su "raw" es { list, details }). */
export function rawTypeKey(raw: unknown): string | null {
  const r = (raw ?? {}) as { list?: Obj; details?: Obj };
  return typeKeyOf(r.list) ?? typeKeyOf(r.details) ?? typeKeyOf(raw as Obj);
}

export interface PlanHint { date: string; sport: string; slot: string }

export interface SportCtx { custom?: CustomSport[]; overrides?: Record<string, string>; template?: WeekTemplate }

/**
 * Decide qué deporte es una actividad.
 * 1) Lo que él eligió antes con "Cambiar tipo" para ese tipo de Garmin.
 * 2) El tipo de Garmin (fútbol, ciclismo, natación… y los deportes propios).
 * 3) Las carreras: los tramos de carrera del hybrid se graban como "running" en el reloj, así que
 *    se marcan como hybrid si ese día había hybrid planificado a esa hora (o, sin plan, según su semana tipo).
 */
export function classifySport(typeKey: string, iso: string, plans: PlanHint[], distanceM: number | null = null, ctx: SportCtx = {}): Sport {
  const k = typeKey.toLowerCase();
  const date = localDate(iso);
  const hour = localHour(iso);
  const wd = weekdayIndex(date);
  const template = ctx.template ?? DEFAULT_WEEK;
  const dayTpl = template.days[wd] ?? []; // weekdayIndex: 0 = lunes
  const sameDay = plans.filter((p) => p.date === date);

  if (!k.includes("run")) {
    if (ctx.overrides?.[k]) return ctx.overrides[k];
    const s = sportFromGarmin(k, ctx.custom);
    // Fuerza en un día de CrossFit (planificado o de su semana tipo) = CrossFit
    if (s === "fuerza" && (sameDay.some((p) => p.sport === "crossfit") || dayTpl.some((t) => t.sport === "crossfit" || /crossfit/i.test(t.nota ?? "")))) return "crossfit";
    return s ?? "other";
  }

  const hybridPlan = sameDay.find((p) => p.sport === "hybrid");
  if (hybridPlan) {
    const runPlanned = sameDay.some((p) => p.sport === "running");
    if (!runPlanned) return "hybrid";
    if (hybridPlan.slot === "manana" && hour < 14) return "hybrid";
    if (hybridPlan.slot === "tarde" && hour >= 14) return "hybrid";
    return "running";
  }
  if (sameDay.some((p) => p.sport === "crossfit") && !sameDay.some((p) => p.sport === "running")) return "crossfit";
  if (sameDay.length > 0) return "running";
  // Sin plan: según su semana tipo. Los tramos de carrera del hybrid/CrossFit son cortos (2-5 km)
  const short = distanceM != null && distanceM < 6000;
  const tplHybrid = dayTpl.find((t) => t.sport === "hybrid");
  if (tplHybrid && short) {
    const fits = tplHybrid.slot === "unico" || (tplHybrid.slot === "manana" ? hour < 14 : hour >= 14);
    if (fits) return "hybrid";
  }
  const tplCross = dayTpl.find((t) => t.sport === "crossfit" || (t.sport === "descanso" && /crossfit/i.test(t.nota ?? "")));
  if (tplCross && distanceM != null && distanceM < 4000) return "crossfit";
  return "running";
}

export interface ActivityRow {
  id: number;
  sport: Sport;
  garmin_type: string;
  name: string | null;
  start_time: string;
  local_date: string;
  distance_m: number | null;
  duration_s: number | null;
  elapsed_s: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  avg_speed: number | null;
  elevation_gain: number | null;
  cadence: number | null;
  calories: number | null;
  training_effect: number | null;
  rpe: number | null;
  feel: string | null;
  raw: Obj;
}

/** Junta el resumen de la lista y el detalle de la actividad en una fila de la tabla. */
export function normalizeActivity(item: Obj, details: Obj | null, plans: PlanHint[], ctx: SportCtx = {}): ActivityRow | null {
  const id = num(item, "activityId") ?? num(details ?? undefined, "activityId");
  const iso = startIso(item) ?? (details ? startIso((details.summaryDTO as Obj) ?? details) : null);
  if (!id || !iso) return null;
  const s = (details?.summaryDTO as Obj | undefined) ?? undefined;
  const typeKey = typeKeyOf(item) ?? typeKeyOf(details) ?? "other";

  const rpeRaw = num(s, "directWorkoutRpe") ?? num(item, "directWorkoutRpe");
  const feelRaw = num(s, "directWorkoutFeel") ?? num(item, "directWorkoutFeel");
  const feelKey = feelRaw == null ? null : Math.round(feelRaw / 25) * 25;

  return {
    id,
    sport: classifySport(typeKey, iso, plans, num(item, "distance") ?? num(s, "distance"), ctx),
    garmin_type: typeKey,
    name: (typeof item.activityName === "string" && item.activityName) || (typeof details?.activityName === "string" ? (details.activityName as string) : null),
    start_time: iso,
    local_date: localDate(iso),
    distance_m: num(item, "distance") ?? num(s, "distance"),
    duration_s: num(item, "duration") ?? num(s, "duration"),
    elapsed_s: num(item, "elapsedDuration") ?? num(s, "elapsedDuration"),
    avg_hr: round(num(item, "averageHR") ?? num(s, "averageHR")),
    max_hr: round(num(item, "maxHR") ?? num(s, "maxHR")),
    avg_speed: num(item, "averageSpeed") ?? num(s, "averageSpeed"),
    elevation_gain: num(item, "elevationGain") ?? num(s, "elevationGain"),
    cadence: num(item, "averageRunningCadenceInStepsPerMinute") ?? num(s, "averageRunCadence", "averageRunningCadenceInStepsPerMinute"),
    calories: num(item, "calories") ?? num(s, "calories"),
    training_effect: roundTo(num(item, "aerobicTrainingEffect") ?? num(s, "trainingEffect", "aerobicTrainingEffect"), 1),
    rpe: rpeRaw == null ? null : Math.max(1, Math.min(10, Math.round(rpeRaw > 10 ? rpeRaw / 10 : rpeRaw))),
    feel: feelKey == null ? null : FEEL_LABELS[feelKey] ?? null,
    raw: { list: item, details: details ?? null },
  };
}

function roundTo(v: number | null, digits: number): number | null {
  if (v == null) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function round(v: number | null): number | null {
  return v == null ? null : Math.round(v);
}
