import { weekStart } from "./dates";

interface LoadActivity {
  sport: string;
  local_date: string;
  duration_s: number | null;
  elapsed_s: number | null;
  avg_hr: number | null;
}

/**
 * Carga de una sesión (TRIMP de Banister): minutos × intensidad según la FC.
 * En hybrid/CrossFit se usa el tiempo total porque el reloj se pausa en la parte de fuerza.
 */
export function sessionLoad(a: LoadActivity, restHr: number, maxHr: number): number {
  const mins = Number((a.sport === "hybrid" || a.sport === "crossfit" ? a.elapsed_s || a.duration_s : a.duration_s) || 0) / 60;
  if (!mins) return 0;
  const hr = a.avg_hr ?? (a.sport === "padel" ? restHr + (maxHr - restHr) * 0.55 : restHr + (maxHr - restHr) * 0.6);
  const hrr = Math.min(1, Math.max(0, (hr - restHr) / (maxHr - restHr)));
  return Math.round(mins * hrr * 0.64 * Math.exp(1.92 * hrr));
}

export interface WeekLoad { week: string; total: number; bySport: Record<string, number> }

export function weeklyLoads(acts: LoadActivity[], restHr: number, maxHr: number, weeks: string[]): WeekLoad[] {
  const map = new Map<string, WeekLoad>(weeks.map((w) => [w, { week: w, total: 0, bySport: {} }]));
  for (const a of acts) {
    const w = map.get(weekStart(a.local_date));
    if (!w) continue;
    const l = sessionLoad(a, restHr, maxHr);
    w.total += l;
    const key = a.sport;
    w.bySport[key] = (w.bySport[key] || 0) + l;
  }
  return weeks.map((w) => map.get(w)!);
}

/** Compara la semana con la media de las 4 anteriores. */
export function rampInfo(loads: WeekLoad[], idx: number): { ratio: number | null; message: string | null } {
  const prev = loads.slice(Math.max(0, idx - 4), idx).map((l) => l.total).filter((x) => x > 0);
  if (prev.length < 2) return { ratio: null, message: null };
  const base = prev.reduce((a, b) => a + b, 0) / prev.length;
  const ratio = loads[idx].total / base;
  if (ratio > 1.3) return { ratio, message: `La última semana completa superó en un ${Math.round((ratio - 1) * 100)} % la media de las cuatro anteriores. Conviene una progresión más gradual.` };
  if (ratio < 0.6) return { ratio, message: "La última semana completa tuvo una carga inferior al 60 % de la media de las cuatro anteriores." };
  return { ratio, message: null };
}
