import "server-only";
import { db } from "../db";
import { addDays } from "../dates";
import { getEvents, getPauses, getStrengthPrefs, getWeekTemplate, pickNextEvent } from "../kvdata";
import { sportLabel, type WeekTemplate } from "../sports";
import { FOCOS, MATERIALS, STRENGTH_RULES, blocksText, cleanBlocks, pausesBetween, strengthCatalogForPrompt, strengthTarget, type SportPause } from "../strength";

export const pauseText = (ps: SportPause[]) => ps.map((p) => `${sportLabel(p.sport)} EN PAUSA del ${p.desde} al ${p.hasta} (incluidos): esos días NO lo pongas aunque esté en su semana tipo; el hueco queda libre`).join("\n");

export const materialText = (mat: string[]) => mat.length ? mat.map((m) => MATERIALS.find((x) => x.key === m)?.label ?? m).join(", ") : "ninguno apuntado: solo peso corporal y lo que hay en una casa (silla, escalón, pared, toalla)";

/** Días de la semana tipo con cada deporte, sin los que están en pausa. */
export function countSport(t: WeekTemplate, weekStartDate: string, pauses: SportPause[], sports: string[]): number {
  return t.days.reduce((n, day, i) => {
    const d = addDays(weekStartDate, i);
    return n + day.filter((s) => sports.includes(s.sport) && !pauses.some((p) => p.sport === s.sport && p.desde <= d && p.hasta >= d)).length;
  }, 0);
}

/** Lo que necesita el entrenador para poner la fuerza de una semana: cuántas sesiones, material, historial y biblioteca. */
export async function strengthPlanning(weekStartDate: string): Promise<string> {
  const weekEnd = addDays(weekStartDate, 6);
  const [prefs, allPauses, template, events, hist] = await Promise.all([
    getStrengthPrefs(), getPauses(), getWeekTemplate(), getEvents(),
    db().from("planned_workouts").select("date,title,status,target").eq("sport", "fuerza").gte("date", addDays(weekStartDate, -35)).lt("date", weekStartDate).order("date"),
  ]);
  const pauses = pausesBetween(allPauses, weekStartDate, weekEnd);
  const race = pickNextEvent(events, weekStartDate);
  const goal = strengthTarget({
    prefs,
    box: countSport(template, weekStartDate, pauses, ["hybrid", "crossfit"]),
    own: countSport(template, weekStartDate, pauses, ["fuerza"]),
    runs: countSport(template, weekStartDate, pauses, ["running"]),
    daysToRace: race ? Math.round((Date.parse(race.date) - Date.parse(weekStartDate)) / 864e5) : null,
  });
  const rows = (hist.data || []) as { date: string; title: string; status: string; target: { foco?: string; bloques?: unknown } | null }[];
  return [
    "## FUERZA Y MOVILIDAD ESTA SEMANA",
    pauses.length ? pauseText(pauses) : "",
    goal.n ? `Pon ${goal.n} ${goal.n === 1 ? "sesión" : "sesiones"} de fuerza (sport "fuerza"): ${goal.why}. Si no cabe${goal.n > 1 ? "n todas" : ""} dejando un día de descanso completo, pon menos.` : `No añadas sesiones de fuerza: ${goal.why}.`,
    `Material que tiene: ${materialText(prefs.material)}.`,
    "Si en su semana tipo la nota de un día de fuerza dice que sigue su propia rutina, no la diseñes: déjale solo un título y sin bloques.",
    "",
    "## HISTORIAL DE FUERZA (últimas 5 semanas)",
    rows.map((r) => { const b = cleanBlocks(r.target?.bloques); return `${r.date} · ${r.title}${r.target?.foco ? ` (${FOCOS[r.target.foco] ?? r.target.foco})` : ""} · ${r.status === "done" ? "hecha" : r.status === "skipped" ? "NO la hizo" : "sin marcar"}${b ? ` · ${blocksText(b)}` : ""}`; }).join("\n") || "(ninguna todavía: empieza por lo básico)",
    "",
    "## BIBLIOTECA DE FUERZA Y MOVILIDAD",
    strengthCatalogForPrompt(prefs.material),
    "",
    STRENGTH_RULES,
  ].join("\n");
}
