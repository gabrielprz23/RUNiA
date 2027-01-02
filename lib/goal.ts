import "server-only";
import { db } from "./db";
import { addDays, daysBetween, localDate, weekStart } from "./dates";
import { workoutById } from "./coach/workouts";
import { goalSeconds } from "./goal-time";
import { hybridFormat } from "./hybrid-race";
import type { RaceEvent } from "./kvdata";
import { raceMeters } from "./predict";
import { estimateHistory, type EstimatePoint } from "./race-estimate";

const PREP_DAYS = 23 * 7; // las cuatro fases hasta la carrera
const QUALITY = new Set(["umbral", "vo2", "especifico", "fuerza_velocidad", "control", "hibrida"]);
const QUALITY_NAME = /umbral|series|tempo|interval|cuestas|fartlek|ritmo de|progresiv|test|vo2|hyrox|simulacro/i;

export interface GoalProgress {
  kind: "tiempo" | "ritmo" | null; meters: number | null; target: number | null;
  points: EstimatePoint[]; weeks: { week: string; km: number }[];
  totalKm: number; longestKm: number; longestDate: string | null;
  sessions: { done: number; planned: number }; quality: number;
}

/** La preparación de una carrera, desde que empezó hasta hoy. */
export async function goalProgress(ev: RaceEvent, today = localDate()): Promise<GoalProgress> {
  const meters = raceMeters(ev.distance, ev.name);
  const kind = meters ? "tiempo" : hybridFormat(ev.distance, ev.name) ? "ritmo" : null;
  // Como mínimo, las últimas 12 semanas, aunque la carrera quede lejos
  const byRace = addDays(ev.date, -PREP_DAYS), recent = addDays(today, -84);
  const from = weekStart(byRace < recent ? byRace : recent);
  const dates: string[] = [];
  for (let d = addDays(from, 6); d < today; d = addDays(d, 7)) dates.push(d);
  dates.push(today);

  const [points, acts, plans] = await Promise.all([
    kind ? estimateHistory(ev, dates) : Promise.resolve([]),
    db().from("activities").select("local_date,distance_m").eq("sport", "running").gte("local_date", from).lte("local_date", today).order("local_date"),
    db().from("planned_workouts").select("date,title,sport,status,target").gte("date", from).lt("date", addDays(today, 1)).neq("sport", "descanso"),
  ]);
  const runs = ((acts.data || []) as { local_date: string; distance_m: number | null }[]).map((r) => ({ d: r.local_date, km: Number(r.distance_m || 0) / 1000 }));
  const firstWeek = runs.length ? weekStart(runs[0].d) : weekStart(today);
  const weeks: { week: string; km: number }[] = [];
  for (let w = firstWeek; w <= today; w = addDays(w, 7)) weeks.push({ week: w, km: runs.filter((r) => r.d >= w && r.d < addDays(w, 7)).reduce((s, r) => s + r.km, 0) });
  const long = runs.reduce<{ d: string; km: number } | null>((m, r) => (!m || r.km > m.km ? r : m), null);

  const rows = ((plans.data || []) as { date: string; title: string; sport: string; status: string; target: { tipo?: string } | null }[])
    .filter((r) => r.status === "done" || r.date < today); // lo de hoy que aún no ha hecho no cuenta como fallado
  const done = rows.filter((r) => r.status === "done");
  const quality = done.filter((r) => { const w = workoutById(r.target?.tipo); return w ? QUALITY.has(w.familia) : (r.sport === "running" || r.sport === "hybrid") && QUALITY_NAME.test(r.title); }).length;
  return {
    kind, meters, target: meters ? goalSeconds(ev.goal, meters) : null, points, weeks,
    totalKm: runs.reduce((s, r) => s + r.km, 0), longestKm: long?.km ?? 0, longestDate: long?.d ?? null,
    sessions: { done: done.length, planned: rows.length }, quality,
  };
}

export const weeksLeft = (date: string, today: string) => Math.ceil(daysBetween(today, date) / 7);
