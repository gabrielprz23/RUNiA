import "server-only";
import { db } from "../db";
import { addDays, localDate } from "../dates";
import { hybridFormat } from "../hybrid-race";
import { getEvents, getPauses, getWeekTemplate, type RaceEvent } from "../kvdata";
import { raceMeters } from "../predict";
import { currentVdot } from "../race-estimate";
import { getAilments, seriousAilment, stopsRunning } from "./ailments";
import { trainingPaces } from "./paces";
import type { CheckRace, WeekCheckInput } from "./plan-check";
import { weekTarget } from "./week-target";

const kmOf = (e: RaceEvent): number | null => {
  const m = raceMeters(e.distance, e.name) ?? hybridFormat(e.distance, e.name)?.total;
  if (m) return m / 1000;
  const t = `${e.distance} ${e.name}`.match(/(\d+(?:[.,]\d+)?)\s*k/i);
  return t ? Number(t[1].replace(",", ".")) : null;
};
export const toRace = (e: RaceEvent): CheckRace => ({ name: e.name, date: e.date, distance: e.distance, priority: e.priority, km: kmOf(e), sport: hybridFormat(e.distance, e.name) ? "hybrid" : "running" });

/** Todo lo que hace falta para decidir y repasar una semana, con números y no a ojo. */
export async function weekData(weekStart: string, fromDate?: string): Promise<Omit<WeekCheckInput, "sessions">> {
  const today = localDate(), to = addDays(weekStart, 6), from = [weekStart, fromDate ?? "", today].filter((d) => d <= to).sort().at(-1)!;
  const [acts, events, pauses, template, ailments, vdot] = await Promise.all([
    db().from("activities").select("local_date,distance_m,sport").gte("local_date", addDays(weekStart, -56)).lte("local_date", to),
    getEvents(), getPauses(), getWeekTemplate(), getAilments(), currentVdot(today).catch(() => null),
  ]);
  const rows = (acts.data || []) as { local_date: string; distance_m: number | null; sport: string }[];
  const runs = rows.filter((r) => r.sport === "running").map((r) => ({ date: r.local_date, km: Number(r.distance_m || 0) / 1000 }));
  const races = events.filter((e) => e.date >= addDays(weekStart, -17) && e.date <= addDays(to, 21)).map(toRace), open = seriousAilment(ailments, today), bad = open && stopsRunning(open) ? open : null;
  return {
    from, to, template, pauses, races,
    target: weekTarget({ weekStart, runs, races: races.filter((r) => r.sport === "running"), seriousInjury: !!bad && bad.correr !== "suave" }),
    paces: vdot ? trainingPaces(vdot) : null,
    injury: bad ? { zona: bad.zona, ultima: bad.correr === "suave" ? addDays(bad.ultima, -4) : bad.ultima } : null,
    doneKm: runs.filter((r) => r.date >= weekStart && !races.some((x) => x.date === r.date)).reduce((s, r) => s + r.km, 0),
  };
}
