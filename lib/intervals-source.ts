import "server-only";
import { gunzipSync } from "fflate";

// Intervals.icu como FUENTE de datos (para relojes que no son Garmin: Amazfit, Huawei, Polar, Coros, Suunto…).
// Se traduce todo al mismo formato que llega de Garmin, así el resto de la app no cambia.

type Obj = Record<string, unknown>;
const BASE = "https://intervals.icu/api/v1";
const creds = () => ({ key: process.env.INTERVALS_API_KEY?.trim() || "", athlete: process.env.INTERVALS_ATHLETE_ID?.trim() || "" });

/** ¿De dónde salen los entrenos y la salud? DATA_SOURCE manda; si no, Garmin si hay clave, y si no, Intervals.icu. */
export function dataSource(): "garmin" | "intervals" {
  const forced = (process.env.DATA_SOURCE || "").trim().toLowerCase();
  if (forced === "garmin" || forced === "intervals") return forced;
  if (process.env.GARMIN_API_KEY?.trim()) return "garmin";
  const c = creds();
  return c.key && c.athlete ? "intervals" : "garmin";
}
export const usingIntervals = () => dataSource() === "intervals";

async function iget(path: string, params?: Record<string, string>, raw = false): Promise<unknown> {
  const { key, athlete } = creds();
  if (!key || !athlete) throw new Error("Faltan INTERVALS_API_KEY e INTERVALS_ATHLETE_ID");
  const url = `${BASE}${path.replace("{a}", encodeURIComponent(athlete))}${params ? "?" + new URLSearchParams(params) : ""}`;
  const res = await fetch(url, {
    headers: { Authorization: `Basic ${Buffer.from(`API_KEY:${key}`).toString("base64")}`, Accept: raw ? "*/*" : "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 401 || res.status === 403) throw new Error("Intervals.icu no acepta la clave: revisa INTERVALS_API_KEY e INTERVALS_ATHLETE_ID");
  if (!res.ok) throw new Error(`Intervals.icu ${path.split("?")[0]} → ${res.status}`);
  if (raw) return new Uint8Array(await res.arrayBuffer());
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// Tipos de Intervals (como los de Strava) → claves de Garmin que ya entiende la app
const TYPE_MAP: Record<string, string> = {
  Run: "running", TrailRun: "trail_running", VirtualRun: "treadmill_running",
  Ride: "cycling", VirtualRide: "indoor_cycling", MountainBikeRide: "mountain_biking", GravelRide: "gravel_cycling", EBikeRide: "e_bike_fitness", TrackRide: "track_cycling",
  Walk: "walking", Hike: "hiking", Swim: "lap_swimming", OpenWaterSwim: "open_water_swimming",
  WeightTraining: "strength_training", Crossfit: "crossfit", HighIntensityIntervalTraining: "hiit", Workout: "fitness_equipment",
  Padel: "padel", Tennis: "tennis", Pickleball: "pickleball", Squash: "squash", Badminton: "badminton", Racquetball: "racquetball",
  Soccer: "soccer", Yoga: "yoga", Pilates: "pilates", Elliptical: "elliptical", Rowing: "rowing", VirtualRow: "indoor_rowing", StairStepper: "stair_climbing",
};
const snake = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Una actividad de Intervals.icu con la forma de la lista de Garmin. */
export function toGarminLike(a: Obj): Obj | null {
  const icuId = String(a.id ?? "");
  const id = Number(icuId.replace(/^i/, ""));
  if (!id || !a.start_date_local) return null;
  const type = String(a.type ?? "Other");
  const feel = n(a.feel); // 1 = muy fuerte … 5 = muy débil
  const local = String(a.start_date_local);
  return {
    activityId: id,
    icu_id: icuId,
    activityName: a.name ?? null,
    startTimeLocal: local.replace("T", " ").slice(0, 19),
    startTimeGMT: a.start_date ? String(a.start_date).replace("T", " ").replace("Z", "").slice(0, 19) : undefined,
    activityType: { typeKey: TYPE_MAP[type] ?? snake(type) },
    distance: n(a.distance),
    duration: n(a.moving_time) ?? n(a.elapsed_time),
    elapsedDuration: n(a.elapsed_time),
    movingDuration: n(a.moving_time),
    averageHR: n(a.average_heartrate),
    maxHR: n(a.max_heartrate),
    averageSpeed: n(a.average_speed),
    elevationGain: n(a.total_elevation_gain),
    averageRunningCadenceInStepsPerMinute: n(a.average_cadence),
    calories: n(a.calories),
    directWorkoutRpe: n(a.icu_rpe),
    directWorkoutFeel: feel == null ? null : (5 - feel) * 25,
    trainingLoad: n(a.icu_training_load),
    source: a.source ?? null,
  };
}

export async function icuActivities(from: string, to: string): Promise<Obj[]> {
  const list = (await iget("/athlete/{a}/activities", { oldest: from, newest: to })) as Obj[] | null;
  return (Array.isArray(list) ? list : []).map(toGarminLike).filter((x): x is Obj => !!x);
}

/** El archivo FIT de una actividad (el original si lo hay; si no, el que genera Intervals). */
export async function icuFit(activityId: number): Promise<Uint8Array> {
  let lastErr: Error | null = null;
  for (const path of [`/activity/i${activityId}/file`, `/activity/i${activityId}/fit-file`]) {
    try {
      let buf = (await iget(path, undefined, true)) as Uint8Array;
      if (buf[0] === 0x1f && buf[1] === 0x8b) buf = gunzipSync(buf);
      // Un .fit lleva ".FIT" en los bytes 8-11
      if (buf.length > 12 && String.fromCharCode(buf[8], buf[9], buf[10], buf[11]) === ".FIT") return buf;
      lastErr = new Error("El archivo no es un .fit");
    } catch (e) {
      lastErr = e as Error;
    }
  }
  throw lastErr ?? new Error("Sin archivo de la actividad");
}

export interface WellnessRow {
  date: string; resting_hr: number | null; hrv_last_night: number | null; hrv_weekly_avg: null; hrv_status: null;
  sleep_seconds: number | null; sleep_score: number | null; body_battery_high: null; body_battery_low: null; stress_avg: number | null;
  raw: Obj; updated_at: string;
}

export async function icuWellness(from: string, to: string): Promise<WellnessRow[]> {
  const list = (await iget("/athlete/{a}/wellness", { oldest: from, newest: to })) as Obj[] | null;
  const int = (v: unknown) => (n(v) == null ? null : Math.round(n(v) as number));
  return (Array.isArray(list) ? list : [])
    .filter((w) => typeof w.id === "string")
    .map((w) => ({
      date: String(w.id).slice(0, 10),
      resting_hr: int(w.restingHR),
      hrv_last_night: int(w.hrv),
      hrv_weekly_avg: null,
      hrv_status: null,
      sleep_seconds: int(w.sleepSecs),
      sleep_score: int(w.sleepScore),
      body_battery_high: null,
      body_battery_low: null,
      stress_avg: int(w.stress),
      raw: { intervals: w },
      updated_at: new Date().toISOString(),
    }))
    .filter((r) => r.resting_hr != null || r.hrv_last_night != null || r.sleep_seconds != null || r.sleep_score != null);
}

/** FC máxima, umbral y reposo de su perfil de Intervals.icu (ajustes de carrera). */
export async function icuHr(): Promise<{ max_hr: number | null; rest_hr: number | null; lthr: number | null } | null> {
  const a = (await iget("/athlete/{a}")) as Obj | null;
  if (!a) return null;
  const settings = (Array.isArray(a.sportSettings) ? a.sportSettings : []) as Obj[];
  const run = settings.find((s) => Array.isArray(s.types) && (s.types as string[]).includes("Run")) ?? settings[0];
  const out = { max_hr: n(run?.max_hr), rest_hr: n(a.icu_resting_hr), lthr: n(run?.lthr) };
  return out.max_hr || out.lthr || out.rest_hr ? out : null;
}

/** Último VO2máx que tenga en Intervals.icu (viene del reloj). */
export async function icuVo2(): Promise<number | null> {
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  const list = (await iget("/athlete/{a}/wellness", { oldest: from, newest: to })) as Obj[] | null;
  for (const w of [...(list ?? [])].reverse()) if (n(w.vo2max)) return Math.round((w.vo2max as number) * 10) / 10;
  return null;
}
