// Cuánto ocupa una sesión planificada: kilómetros y tiempo aproximados, sumando sus pasos.
// Un paso por tiempo se pasa a metros con su ritmo objetivo, y uno por distancia, a tiempo.
import { fmtDistance, fmtDuration, normalizeSteps, type Step } from "./intervals-format";

export interface WorkoutSize { km: number | null; min: number | null; /** Los km dependen del ritmo (hay pasos por tiempo). */ kmApprox: boolean }

const EASY = new Set(["calentamiento", "enfriamiento", "rodaje"]);
const REST = new Set(["recuperacion", "descanso"]);
const kind = (s: Step) => (s.tipo ?? "").toLowerCase();

const seconds = (d?: string | null): number | null => {
  const f = fmtDuration(d);
  return f ? parseFloat(f) * (f.endsWith("h") ? 3600 : f.endsWith("m") ? 60 : 1) : null;
};
const meters = (d?: string | null): number | null => {
  const f = d ? fmtDistance(d) : null;
  return f ? parseFloat(f) * (f.endsWith("km") ? 1000 : 1) : null;
};
/** Ritmo medio (s/km) de un objetivo: "4:20-4:30/km" → 265. */
function paceOf(o?: string | null): number | null {
  const m = String(o ?? "").match(/(\d{1,2}):(\d{2})(?:\s*(?:min)?\s*(?:\/\s*km)?\s*[-–a]\s*(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const a = +m[1] * 60 + +m[2], b = m[3] ? +m[3] * 60 + +m[4] : a;
  const p = (a + b) / 2;
  return p >= 150 && p <= 900 ? p : null;
}

export function workoutSize(target: unknown): WorkoutSize {
  const t = (target && typeof target === "object" ? target : {}) as { distancia_km?: unknown; duracion_min?: unknown; ritmo?: string | null; pasos?: Step[] | null };
  const n = (x: unknown) => (Number(x) > 0 ? Number(x) : null);
  const said = { km: n(t.distancia_km), min: n(t.duracion_min) };

  const steps = normalizeSteps(t.pasos).flatMap((s) => (kind(s) === "repetir" && Array.isArray(s.pasos) ? Array.from({ length: Math.min(Math.max(1, Number(s.veces) || 1), 60) }, () => s.pasos!).flat() : [s]));
  if (steps.length) {
    const paces = (f: (s: Step) => boolean) => steps.filter(f).map((s) => paceOf(s.objetivo)).filter((x): x is number => x != null);
    const work = paces((s) => !EASY.has(kind(s)) && !REST.has(kind(s)));
    // Si a un paso suave le falta el ritmo: el de otro paso suave o, si no, bastante más lento que las series
    const easy = paces((s) => EASY.has(kind(s)))[0] ?? (work.length ? Math.min(...work) + 80 : 390);
    let m = 0, sec = 0, byTime = false, ok = true;
    for (const s of steps) {
      const d = s.distancia ? meters(s.distancia) : null, dur = d == null ? seconds(s.duracion) : null;
      if (d == null && dur == null) { ok = false; break; } // "hasta pulsar vuelta": no se sabe
      const o = String(s.objetivo ?? "").toLowerCase(), rest = REST.has(kind(s));
      const still = rest && dur != null && /parad|ejercicio|estátic|estatic|de pie/.test(o);
      const p = paceOf(s.objetivo) ?? (rest ? (/andar|andando|camin/.test(o) ? 660 : easy + 30) : EASY.has(kind(s)) ? easy : work[0] ?? easy);
      if (d != null) { m += d; sec += (d / 1000) * p; }
      else { sec += dur!; if (!still) { m += (dur! / p) * 1000; byTime = true; } }
    }
    if (ok) return { km: m / 1000, min: sec / 60, kmApprox: byTime };
  }
  // Sin pasos: lo que dijo el entrenador y, si falta uno de los dos, se saca con el ritmo de toda la sesión
  const p = /serie|recta|cambio|bloque|final/i.test(String(t.ritmo ?? "")) ? null : paceOf(t.ritmo);
  return {
    km: said.km ?? (said.min && p ? (said.min * 60) / p : null),
    min: said.min ?? (said.km && p ? (said.km * p) / 60 : null),
    kmApprox: said.km == null,
  };
}

/** "9,5": al medio kilómetro si es aproximado; si no, tal cual. */
export const kmText = (z: WorkoutSize): string | null =>
  z.km == null ? null : String(z.kmApprox && z.km >= 3 ? Math.round(z.km * 2) / 2 : Math.round(z.km * 10) / 10).replace(".", ",");
/** "55 min", "1 h 10": redondeado a 5 minutos. */
export function minText(z: WorkoutSize): string | null {
  if (z.min == null) return null;
  const r = z.min >= 20 ? Math.round(z.min / 5) * 5 : Math.round(z.min);
  return r >= 60 ? `${Math.floor(r / 60)} h${r % 60 ? ` ${String(r % 60).padStart(2, "0")}` : ""}` : `${r} min`;
}
