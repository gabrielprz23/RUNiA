import "server-only";
import { db, kvGet } from "./db";
import { addDays, localDate, weekStart, weekdayIndex } from "./dates";
import { computeReadiness, Readiness } from "./readiness";
import { rampInfo, weeklyLoads, WeekLoad } from "./load";
import { getForecast, heatAdvice, HeatAdvice, typicalHour } from "./weather";
import { getCheckin } from "./kvdata";
import type { PlannedWorkout, Wellness } from "./types";

export async function getWellness(days = 45): Promise<Wellness[]> {
  const { data } = await db().from("wellness_daily").select("*").gte("date", addDays(localDate(), -days)).order("date");
  return (data || []) as Wellness[];
}

export async function getReadiness(date = localDate(), wellness?: Wellness[]): Promise<Readiness> {
  const w = wellness ?? (await getWellness());
  return computeReadiness(w.filter((x) => x.date <= date), date, await getCheckin(date));
}

/** FC en reposo y máxima para calcular la carga. */
async function hrRefs(wellness: Wellness[]): Promise<{ rest: number; max: number }> {
  const rests = wellness.map((w) => w.resting_hr).filter((x): x is number => !!x).sort((a, b) => a - b);
  const rest = rests.length ? rests[Math.floor(rests.length / 2)] : 55;
  const zones = await kvGet<{ floors: number[] | null }>("hr_zones");
  const { data } = await db().from("activities").select("max_hr").order("max_hr", { ascending: false, nullsFirst: false }).limit(1);
  const max = Math.max(Number(data?.[0]?.max_hr) || 0, zones?.floors ? Math.round(zones.floors[4] / 0.9) : 0) || 190;
  return { rest, max };
}

export async function getLoads(weeks = 8, wellness?: Wellness[]): Promise<{ loads: WeekLoad[]; ramp: { ratio: number | null; message: string | null } }> {
  const current = weekStart(localDate());
  const ws = Array.from({ length: weeks }, (_, i) => addDays(current, -7 * (weeks - 1 - i)));
  const { data } = await db().from("activities").select("sport,local_date,duration_s,elapsed_s,avg_hr").gte("local_date", ws[0]);
  const refs = await hrRefs(wellness ?? (await getWellness()));
  const loads = weeklyLoads((data || []) as never[], refs.rest, refs.max, ws);
  // Se compara la última semana completa con las 4 anteriores
  return { loads, ramp: rampInfo(loads, loads.length - 2) };
}

export async function heatForPlans(plans: PlannedWorkout[]): Promise<Map<string, HeatAdvice>> {
  const out = new Map<string, HeatAdvice>();
  const run = plans.filter((p) => p.sport === "running" || p.sport === "hybrid");
  if (!run.length) return out;
  const forecast = await getForecast();
  for (const p of run) {
    const h = heatAdvice(forecast, p.date, typicalHour(weekdayIndex(p.date), p.slot));
    if (h) out.set(p.id, h);
  }
  return out;
}

export async function getPrediction() {
  return kvGet<{ carrera: string; tiempo: string; rango: string; motivo: string; at: string }>("prediction");
}
