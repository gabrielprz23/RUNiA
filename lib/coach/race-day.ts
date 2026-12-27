import "server-only";
import { db } from "../db";
import { addDays, localDate } from "../dates";
import { getEvents } from "../kvdata";
import { isExtra, raceDayChanges } from "../race-day";
import { ensureSteps } from "./steps-fix";
import type { PlannedWorkout } from "../types";

/** Separa en el plan guardado el calentamiento y el enfriamiento de las próximas carreras. Devuelve cuántas sesiones ha tocado. */
export async function separateRaceDaysInPlan(): Promise<number> {
  const today = localDate(), events = (await getEvents()).filter((e) => e.date >= today && e.date <= addDays(today, 20));
  if (!events.length) return 0;
  const { data } = await db().from("planned_workouts").select("*").in("date", [...new Set(events.map((e) => e.date))]).in("status", ["planned", "changed"]).is("activity_id", null);
  const rows = (data || []) as PlannedWorkout[], changes = raceDayChanges(rows, events);
  let n = 0;
  // Primero la carrera; si otra pasada a la vez ya la ha separado, no se crean las partes dos veces
  const lost = new Set<string>();
  for (const c of [...changes].sort((a, b) => (a.index == null ? 1 : 0) - (b.index == null ? 1 : 0))) {
    const s = c.session;
    if (c.index != null) {
      const row = rows[c.index], had = (row.target as { parte?: string } | null)?.parte;
      let q = db().from("planned_workouts").update({ title: s.title, details: s.details ?? null, target: s.target, updated_at: new Date().toISOString() }).eq("id", row.id);
      if (!had) q = q.is("target->>parte", null);
      const { data: hit, error } = await q.select("id");
      if (error) throw new Error(error.message);
      if (hit?.length) n++; else lost.add(s.date);
    } else if (!lost.has(s.date)) {
      const target = (await ensureSteps(s, false)).target;
      const { error } = await db().from("planned_workouts").insert({ date: s.date, slot: s.slot ?? "unico", sport: s.sport, title: s.title, details: s.details ?? null, why: null, target, status: "planned" });
      if (error) throw new Error(error.message);
      n++;
    }
  }
  return n;
}

/** Un calentamiento o enfriamiento que no se grabó no es un entreno perdido: se quita del plan al día siguiente. */
export async function dropUnrecordedExtras(): Promise<number> {
  const today = localDate();
  const { data } = await db().from("planned_workouts").select("id,target").gte("date", addDays(today, -10)).lt("date", today).eq("status", "planned").is("activity_id", null).in("target->>parte", ["calentamiento", "enfriamiento"]);
  const ids = ((data || []) as { id: string; target: Record<string, unknown> }[]).filter(isExtra).map((r) => r.id);
  if (ids.length) await db().from("planned_workouts").delete().in("id", ids);
  return ids.length;
}
