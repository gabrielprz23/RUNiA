import "server-only";
import { checkSteps } from "./steps-check";
import { isExtra, partOf, partOrder } from "./race-day";
import { workoutSize } from "./workout-size";
import { db } from "./db";
import { addDays } from "./dates";
import type { Activity, Message, PlannedWorkout, Profile } from "./types";

/** Columnas de una actividad para listas y resúmenes (todo menos los datos en bruto de Garmin). */
export const ACTIVITY_LIGHT = "id,sport,garmin_type,name,start_time,local_date,distance_m,duration_s,elapsed_s,avg_hr,max_hr,avg_speed,elevation_gain,cadence,calories,training_effect,rpe,feel,user_note,splits,analysis,analyzed_at";

export interface DayView {
  date: string;
  plans: PlannedWorkout[];
  activities: Activity[];
}

export async function getWeek(weekStartDate: string): Promise<DayView[]> {
  const end = addDays(weekStartDate, 6);
  const [plansRes, actsRes] = await Promise.all([
    db().from("planned_workouts").select("*").gte("date", weekStartDate).lte("date", end).order("slot", { ascending: true }),
    // Sin "raw" (los datos en bruto de Garmin pesan mucho y aquí no hacen falta)
    db().from("activities").select(ACTIVITY_LIGHT).gte("local_date", weekStartDate).lte("local_date", end).order("start_time"),
  ]);
  const plans = (plansRes.data || []) as PlannedWorkout[];
  const acts = (actsRes.data || []) as Activity[];
  const slotOrder = { manana: 0, unico: 1, tarde: 2 } as Record<string, number>;
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStartDate, i);
    return {
      date,
      plans: plans.filter((p) => p.date === date).sort((a, b) => slotOrder[a.slot] - slotOrder[b.slot] || partOrder(a) - partOrder(b)),
      activities: acts.filter((a) => a.local_date === date),
    };
  });
}

export async function getProfile(): Promise<Profile> {
  const { data } = await db().from("profile").select("*").eq("id", 1).maybeSingle();
  return (data || { name: null, about: null, goals: null, coach_notes: null, weekly_schedule: null, race_name: null, race_date: null }) as Profile;
}

export async function getLatestCoachMessage(): Promise<Message | null> {
  const { data } = await db().from("messages").select("*").eq("role", "coach").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (data as Message) ?? null;
}

export function weekStats(days: DayView[]) {
  const acts = days.flatMap((d) => d.activities);
  const runKm = acts.filter((a) => a.sport === "running" || a.sport === "hybrid").reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
  const plannedKm = days
    .flatMap((d) => d.plans)
    .filter((p) => p.sport === "running")
    .reduce((s, p) => s + (workoutSize(p.target).km ?? 0), 0);
  const plannedSessions = days.flatMap((d) => d.plans).filter((p) => p.sport !== "descanso" && !isExtra(p)).length;
  const extras = new Set(days.flatMap((d) => d.plans).filter((p) => isExtra(p) && p.activity_id).map((p) => p.activity_id)); // calentar y soltar en una carrera no son otro entreno
  const totalSeconds = acts.reduce((s, a) => s + Number(a.elapsed_s || a.duration_s || 0), 0);
  return { runKm, plannedKm, done: acts.filter((a) => !extras.has(a.id)).length, plannedSessions, totalSeconds };
}

/** Paso a paso planificado de una actividad (la sesión enlazada o, si no, la de running de ese día). */
export async function planStepsFor(a: Pick<Activity, "id" | "local_date">): Promise<import("./laps").PlanStep[] | null> {
  const pick = (rows: PlannedWorkout[] | null) => {
    for (const p of rows || []) {
      const s = (p.target as { pasos?: unknown } | null)?.pasos;
      // Ya corregidos: si el plan guardó "20 min" donde eran 10 × (1 + 1), el análisis tiene que saberlo
      if (Array.isArray(s) && s.length) return checkSteps({ title: p.title, details: p.details, pasos: s }).pasos as import("./laps").PlanStep[];
    }
    return null;
  };
  const { data: linked } = await db().from("planned_workouts").select("*").eq("activity_id", a.id);
  const fromLinked = pick(linked as PlannedWorkout[] | null);
  if (fromLinked) return fromLinked;
  if ((linked as PlannedWorkout[] | null)?.some(partOf)) return null; // la carrera va libre: los pasos del calentamiento no son suyos
  const { data: sameDay } = await db().from("planned_workouts").select("*").eq("date", a.local_date).eq("sport", "running").neq("status", "skipped");
  return pick(sameDay as PlannedWorkout[] | null);
}
