// Cuánto debería correr la semana que se planifica, calculado con lo que ha hecho. Sin dependencias de servidor.
import { addDays, daysBetween } from "../dates";

export type WeekKind = "lesion" | "carrera" | "afinamiento" | "recuperacion" | "arranque" | "retomar" | "descarga" | "progresion";
export interface WeekTarget {
  kind: WeekKind;
  /** Kilómetros de running (sin contar la carrera ni los tramos del hybrid). null: sin cifra. */
  min: number | null; max: number | null;
  /** Lo más que debería medir la tirada larga. */
  long: number | null;
  text: string;
}
export interface WeekTargetInput {
  weekStart: string;
  /** Carreras a pie de las últimas 8 semanas. */
  runs: { date: string; km: number }[];
  /** Carreras con dorsal: las que vienen y las pasadas. */
  races: { date: string; km: number | null; priority: string }[];
  seriousInjury: boolean;
}

const r1 = (x: number) => Math.round(x);
const half = (x: number) => Math.round(x * 2) / 2;

export function weekTarget(o: WeekTargetInput): WeekTarget {
  const { weekStart } = o;
  // Las 6 últimas semanas completas antes de la que se planifica, de más antigua a más nueva
  const all = Array.from({ length: 6 }, (_, i) => { const w = addDays(weekStart, -7 * (6 - i)), end = addDays(w, 7); return o.runs.filter((r) => r.date >= w && r.date < end).reduce((s, r) => s + r.km, 0); });
  const firstWith = all.findIndex((k) => k > 0), weeks = firstWith < 0 ? [] : all.slice(firstWith);
  const last4 = weeks.slice(-4), avg = last4.length ? last4.reduce((a, b) => a + b, 0) / last4.length : 0, last = weeks.at(-1) ?? 0;
  const longest = o.runs.filter((r) => r.date >= addDays(weekStart, -35) && r.date < weekStart && !o.races.some((x) => x.date === r.date)).reduce((m, r) => Math.max(m, r.km), 0);
  const mk = (kind: WeekKind, lo: number | null, hi: number | null, long: number | null, why: string): WeekTarget => {
    const min = lo == null ? null : r1(lo), max = hi == null ? null : Math.max(r1(hi), (min ?? 0) + 2);
    return { kind, min, max, long: long == null ? null : half(long), text: `${why}${min != null ? ` Running de la semana: entre ${min} y ${max} km en total.` : ""}${long != null ? ` Tirada larga: como mucho ${String(half(long)).replace(".", ",")} km.` : ""}` };
  };
  const done = weeks.length ? ` (semanas anteriores: ${weeks.slice(-4).map((k) => `${r1(k)}`).join(", ")} km)` : "";

  if (o.seriousInjury) return mk("lesion", null, null, null, "LESIÓN ABIERTA: no hay objetivo de kilómetros. Manda lo que dice MOLESTIAS ABIERTAS.");

  const inWeek = o.races.find((r) => r.date >= weekStart && r.date <= addDays(weekStart, 6) && r.priority !== "C");
  if (inWeek) return mk("carrera", avg * 0.35, avg * 0.6, null, `SEMANA DE CARRERA${done}: la carrera es la sesión de la semana; el resto, corto y suave (sin contar los km de la carrera).`);
  const nextA = o.races.find((r) => r.priority === "A" && r.date > addDays(weekStart, 6) && daysBetween(weekStart, r.date) <= 13);
  if (nextA && avg >= 5) { const big = (nextA.km ?? 10) > 15; return mk("afinamiento", avg * (big ? 0.55 : 0.65), avg * (big ? 0.7 : 0.85), longest * (big ? 0.6 : 0.75), `PUESTA A PUNTO${done}: menos kilómetros y algo de intensidad corta.`); }
  const past = o.races.filter((r) => r.date < weekStart && daysBetween(r.date, weekStart) <= ((r.km ?? 10) > 30 ? 16 : 7) && r.priority !== "C").at(-1);
  if (past && avg >= 5) { const k = past.km ?? 10, [a, b] = k > 30 ? [0.25, 0.45] : k > 15 ? [0.5, 0.75] : [0.65, 0.9]; return mk("recuperacion", avg * a, avg * b, longest * (k > 30 ? 0.5 : 0.8), `RECUPERACIÓN TRAS LA CARRERA del ${past.date}${done}: nada de calidad los primeros ${k > 30 ? "10" : k > 15 ? "5" : "3"} días.`); }
  if (avg < 6 || weeks.length < 2) return mk("arranque", null, null, longest >= 4 ? Math.max(longest * 1.15, longest + 1) : null, `EMPIEZA CASI DE CERO${done}: sesiones cortas (20-40 min, alternando correr y andar si hace falta), sin series, y crecer poco a poco.`);

  const prev = weeks.slice(-4, -1), base = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : avg;
  if (last < base * 0.6) return mk("retomar", base * 0.75, base * 0.95, longest * 0.9, `VUELVE DE UNA SEMANA FLOJA${done}: recuperar el volumen habitual sin pasarse, no compensar lo perdido.`);

  // Semanas seguidas de carga desde la última descarga (una semana claramente por debajo de las de antes)
  let load = 0;
  for (let i = weeks.length - 1; i >= 0; i--) { const b = weeks.slice(Math.max(0, i - 3), i); if (b.length && weeks[i] < (b.reduce((x, y) => x + y, 0) / b.length) * 0.8) break; load++; }
  if (load >= (avg >= 30 ? 3 : 4) && weeks.length >= 4) return mk("descarga", avg * 0.68, avg * 0.82, longest * 0.8, `SEMANA DE DESCARGA${done}: lleva ${load} semanas seguidas de carga. Menos kilómetros y una sola sesión de calidad, más corta.`);
  const ref = Math.max(avg, Math.min(last, avg * 1.15));
  return mk("progresion", ref * 0.95, Math.max(ref * 1.08, ref + 2), Math.max(longest * 1.1, longest + 1.5), `SEMANA DE CARGA nº ${load + 1} desde la última descarga${done}: igual o un poco más que lo que ya hace.`);
}
