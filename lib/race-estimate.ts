import "server-only";
import { db, kvGet, kvSet } from "./db";
import { addDays, localDate } from "./dates";
import { latestVo2 } from "./capabilities";
import { getAthlete, getEvents, type RaceEvent } from "./kvdata";
import { clockText, predictRace, raceMeters, type PredRun, type RacePrediction } from "./predict";
import { hybridFormat, hybridPace, type HybridFormat } from "./hybrid-race";
import { bestEffort, type ImportedHistory } from "./stats";
import type { Split } from "./types";

export const RACE_NAME = /\b(media|marat[oó]n|san silvestre|carrera popular|trofeo|memorial)\b/i;
export const NOT_RACE = /activaci|shakeout|rodaje|entren|series|trail|cross|test/i;

/** VO2máx del reloj, guardado para no pedirlo cada vez. Se renueva una vez al día en la sincronización. */
export async function refreshVo2(): Promise<void> {
  const prev = await kvGet<{ v: number; at: string }>("vo2max").catch(() => null);
  if (prev && Date.now() - Date.parse(prev.at) < 20 * 3600_000) return;
  const v = await latestVo2();
  if (v) await kvSet("vo2max", { v, at: new Date().toISOString() });
}

type Row = { local_date: string; name: string | null; distance_m: number | null; duration_s: number | null; avg_hr: number | null; splits: Split[] | null; f5: number | null; f10: number | null; f21: number | null; vo2: number | null };

/** Estimación calculada para una carrera. null si no es de asfalto o aún no hay datos suficientes. */
export async function estimateRace(ev: Pick<RaceEvent, "name" | "distance">, today = localDate()): Promise<RacePrediction | null> {
  const meters = raceMeters(ev.distance, ev.name);
  return meters ? predictFor(meters, today) : null;
}

export interface HybridEstimate { format: HybridFormat; fast: number; slow: number; /** Ritmo (s/km) al que corre los tramos en el box y en cuántas sesiones. */ box: { pace: number; sessions: number } | null }

/** Ritmo orientativo de los tramos de una competición híbrida. null si no lo es o faltan datos. */
export async function estimateHybrid(ev: Pick<RaceEvent, "name" | "distance">, today = localDate()): Promise<HybridEstimate | null> {
  const format = hybridFormat(ev.distance, ev.name);
  if (!format) return null;
  const [p, { data }] = await Promise.all([
    predictFor(10000, today),
    db().from("activities").select("splits").in("sport", ["hybrid", "crossfit"]).gte("local_date", addDays(today, -90)).not("splits", "is", null),
  ]);
  if (!p) return null;
  const paces = ((data || []) as { splits: Split[] | null }[]).flatMap((r) => {
    const t = (r.splits ?? []).filter((s) => s.kind === "tramo" && s.distance_m >= 200);
    const m = t.reduce((s, x) => s + x.distance_m, 0);
    return t.length >= 2 && m >= 800 ? [t.reduce((s, x) => s + x.duration_s, 0) / (m / 1000)] : [];
  }).sort((a, b) => a - b);
  return { format, ...hybridPace(format, p.vdot), box: paces.length >= 2 ? { pace: paces[Math.floor(paces.length / 2)], sessions: paces.length } : null };
}

/** En texto, para el entrenador. */
export const hybridText = (h: HybridEstimate) => `Ritmo orientativo de sus tramos: ${clockText(h.fast)}-${clockText(h.slow)}/km (calculado por la app con sus datos; es el que ve él).${h.box ? ` En el box corre los tramos a ${clockText(h.box.pace)}/km de mediana (${h.box.sessions} sesiones en 90 días).` : ""} No des un tiempo final de la prueba: no conoces sus estaciones.`;

/** Todo lo que hace falta para calcular la estimación en cualquier día entre dos fechas. */
async function predictInputs(from: string, today: string) {
  const [{ data }, hist, athlete, events, vo2] = await Promise.all([
    db().from("activities")
      .select("local_date,name,distance_m,duration_s,avg_hr,splits,f5:raw->list->fastestSplit_5000,f10:raw->list->fastestSplit_10000,f21:raw->list->fastestSplit_21098,vo2:raw->list->vO2MaxValue")
      .eq("sport", "running").gte("local_date", addDays(from, -400)).lte("local_date", today).order("local_date"),
    kvGet<ImportedHistory>("history_import").catch(() => null),
    getAthlete(),
    getEvents(),
    kvGet<{ v: number }>("vo2max").catch(() => null),
  ]);
  const rows = (data || []) as unknown as Row[];
  const raceDays = new Set(events.filter((e) => raceMeters(e.distance, e.name)).map((e) => e.date));
  const isRace = (date: string, name: string | null, m: number) => m >= 4900 && ((raceDays.has(date) && !NOT_RACE.test(name ?? "")) || (RACE_NAME.test(name ?? "") && !NOT_RACE.test(name ?? "")));
  const ok = (x: unknown): x is number => typeof x === "number" && x > 0;
  const own: PredRun[] = rows.filter((r) => r.distance_m && r.duration_s).map((r) => {
    const best: { m: number; t: number }[] = [];
    for (const [m, f] of [[5000, r.f5], [10000, r.f10], [21097.5, r.f21]] as const) {
      const t = ok(f) ? f : bestEffort(r.splits, m);
      if (ok(t)) best.push({ m, t });
    }
    return { date: r.local_date, distance_m: Number(r.distance_m), duration_s: Number(r.duration_s), avg_hr: r.avg_hr, name: r.name, best, race: isRace(r.local_date, r.name, Number(r.distance_m)) };
  });
  const cutoff = rows[0]?.local_date ?? "9999-12-31";
  const old: PredRun[] = (hist?.activities ?? []).filter((a) => a.s === "running" && a.d < cutoff && a.m > 0 && a.t > 0)
    .map((a) => ({ date: a.d, distance_m: a.m, duration_s: a.t, avg_hr: a.hr ?? null, name: a.n, race: isRace(a.d, a.n, a.m) }));
  return { runs: [...old, ...own], maxHr: athlete.max_hr ?? null, watchVo2: vo2?.v ?? null, vo2: rows.flatMap((r) => (ok(r.vo2) ? [{ date: r.local_date, v: r.vo2 }] : [])) };
}

async function predictFor(meters: number, today: string): Promise<RacePrediction | null> {
  const x = await predictInputs(today, today);
  return predictRace({ meters, today, runs: x.runs, maxHr: x.maxHr, vo2max: x.watchVo2 ?? x.vo2.at(-1)?.v ?? null });
}

/** Su forma de hoy (VDOT), para calcular los ritmos de entrenamiento. null si aún no hay datos. */
export const currentVdot = async (today = localDate()): Promise<number | null> => (await predictFor(10000, today))?.vdot ?? null;

export interface EstimatePoint { date: string; /** Segundos: tiempo final o, en híbrida, ritmo por km de los tramos. */ value: number }
/** Cómo ha ido cambiando la estimación: la misma cuenta, hecha con lo que se sabía cada uno de esos días. */
export async function estimateHistory(ev: Pick<RaceEvent, "name" | "distance">, dates: string[]): Promise<EstimatePoint[]> {
  const meters = raceMeters(ev.distance, ev.name), format = meters ? null : hybridFormat(ev.distance, ev.name);
  if (!dates.length || (!meters && !format)) return [];
  const last = dates[dates.length - 1];
  const x = await predictInputs(dates[0], last);
  return dates.flatMap((date) => {
    // Con menos de 4 carreras recientes el dato no es fiable
    if (x.runs.filter((r) => r.date <= date && r.date > addDays(date, -120)).length < 4) return [];
    const seen = x.vo2.filter((v) => v.date <= date).at(-1)?.v ?? x.vo2[0]?.v ?? x.watchVo2; // siempre con las mismas fuentes: si no, habría saltos que no son mejora
    const p = predictRace({ meters: meters ?? 10000, today: date, runs: x.runs, maxHr: x.maxHr, vo2max: date === last ? x.watchVo2 ?? seen : seen });
    if (!p) return [];
    if (!format) return [{ date, value: p.seconds }];
    const h = hybridPace(format, p.vdot);
    return [{ date, value: (h.fast + h.slow) / 2 }];
  });
}

/** En texto, para el entrenador. */
export function estimateText(name: string, p: RacePrediction): string {
  return `${name}: ${clockText(p.seconds)} (entre ${clockText(p.low)} y ${clockText(p.high)}). Sale de: ${p.sources.map((s) => `${s.label.toLowerCase()} (${s.detail}) → ${clockText(s.seconds)}`).join("; ")}.${p.volumePenalty > 0.005 ? ` Incluye un ${(p.volumePenalty * 100).toFixed(0)} % por volumen de carrera justo para esa distancia (${Math.round(p.kmWeek)} km/semana, tirada más larga ${Math.round(p.longestKm)} km).` : ""}`;
}
