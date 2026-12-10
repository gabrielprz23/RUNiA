import { addDays, weekStart } from "./dates";

interface P { date: string; sport: string; status: string; activity_id: number | null }

/**
 * Semanas seguidas cumpliendo todas las sesiones de running e hybrid planificadas.
 * La semana actual cuenta si lo que ya ha pasado está hecho.
 */
export function weekStreak(plans: P[], today: string): { weeks: number; currentOk: boolean } {
  const relevant = plans.filter((p) => (p.sport === "running" || p.sport === "hybrid") && p.date <= today);
  const done = (p: P) => p.status === "done" || p.activity_id != null;
  const byWeek = new Map<string, P[]>();
  for (const p of relevant) {
    const w = weekStart(p.date);
    byWeek.set(w, [...(byWeek.get(w) || []), p]);
  }
  const current = weekStart(today);
  // hoy no cuenta en contra (aún puedes entrenar)
  const currentList = (byWeek.get(current) || []).filter((p) => p.date < today);
  const currentOk = currentList.every(done);
  let weeks = 0;
  let w = addDays(current, -7);
  while (byWeek.has(w)) {
    if (!byWeek.get(w)!.every(done)) break;
    weeks++;
    w = addDays(w, -7);
  }
  if (currentOk && currentList.length) weeks++;
  return { weeks, currentOk };
}
