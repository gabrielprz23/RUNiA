import { sportLabel } from "./sports";
/** running, hybrid, padel, crossfit, futbol, ciclismo… "descanso", "other" o un deporte propio "c:<Nombre>". */
export type Sport = string;

export interface Activity {
  id: number;
  sport: Sport;
  garmin_type: string | null;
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
  user_note: string | null;
  splits: Split[] | null;
  analysis: Analysis | null;
  analyzed_at: string | null;
}

export interface Split {
  n: number;
  distance_m: number;
  duration_s: number;
  avg_hr: number | null;
  kind?: "km" | "tramo";   // "tramo" = cada trozo de carrera entre pausas (hybrid/CrossFit)
  max_hr?: number | null;
}

export interface Analysis {
  resumen: string;
  ejecucion?: string;
  claves?: string[];
  proximo?: string;
  aprendido?: string | null;
  bien: string;
  mejorar: string;
  por_que: string;
  rpe_estimado: number | null;
  rpe_motivo: string;
  cumplimiento: "cumplido" | "modificado" | "no_planificado" | "parcial";
}

export interface PlannedWorkout {
  id: string;
  date: string;
  slot: "manana" | "tarde" | "unico";
  sport: Sport;
  title: string;
  details: string | null;
  why: string | null;
  target: Record<string, unknown> | null;
  status: "planned" | "done" | "skipped" | "changed";
  change_note: string | null;
  activity_id: number | null;
}

export interface Wellness {
  date: string;
  resting_hr: number | null;
  hrv_last_night: number | null;
  hrv_weekly_avg: number | null;
  hrv_status: string | null;
  sleep_seconds: number | null;
  sleep_score: number | null;
  body_battery_high: number | null;
  body_battery_low: number | null;
  stress_avg: number | null;
  raw?: { hrv?: Record<string, unknown> | null } | null;
}

export interface Message {
  id: number;
  role: "user" | "coach";
  kind: string;
  content: string;
  meta: Record<string, unknown> | null;
  created_at: string;
}

export interface Profile {
  name: string | null;
  about: string | null;
  goals: string | null;
  coach_notes: string | null;
  race_name: string | null;
  race_date: string | null;
  weekly_schedule: Record<string, string[]> | null;
}

/** Nombre de cada deporte (incluidos los propios, que llevan el nombre en la clave). */
export const SPORT_LABEL: Record<string, string> = new Proxy({} as Record<string, string>, { get: (_t, k) => sportLabel(String(k)) });
