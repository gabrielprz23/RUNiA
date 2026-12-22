// Competiciones híbridas (HYROX, DEKA…): RUNiA prepara la parte de CARRERA, que no es una carrera continua
// sino tramos cortos entre estaciones. El formato va en la propia distancia del evento ("Híbrida 6 × 800 m").
import { timeFor } from "./predict";

export interface HybridFormat { n: number; m: number; total: number; label: string }

export const HYBRID_OPTIONS = [
  { value: "HYROX", label: "HYROX · 8 × 1 km", n: 8, m: 1000 },
  { value: "DEKA FIT", label: "DEKA FIT · 10 × 500 m", n: 10, m: 500 },
  { value: "DEKA MILE", label: "DEKA MILE · 10 × 160 m", n: 10, m: 160 },
];

const tramoLabel = (n: number, m: number) => `${n} × ${m >= 1000 && m % 100 === 0 ? `${String(m / 1000).replace(".", ",")} km` : `${m} m`}`;

/** Texto que se guarda como distancia de una híbrida con otros tramos. null si no son válidos. */
export function customHybrid(n: number, m: number): string | null {
  return Number.isFinite(n) && Number.isFinite(m) && n >= 2 && n <= 40 && m >= 50 && m <= 5000 ? `Híbrida ${Math.round(n)} × ${Math.round(m)} m` : null;
}

/** Formato de la carrera si el evento es una competición híbrida con tramos corriendo. */
export function hybridFormat(distance: string | null | undefined, name = ""): HybridFormat | null {
  const d = String(distance ?? "").toLowerCase(), all = `${d} ${name.toLowerCase()}`;
  const make = (n: number, m: number): HybridFormat => ({ n, m, total: n * m, label: tramoLabel(n, m) });
  const own = d.match(/h[ií]brid\w*\D*(\d+)\s*[x×]\s*([\d.,]+)\s*(km|m)\b/);
  if (own) {
    const m = Number(own[2].replace(",", ".")) * (own[3] === "km" ? 1000 : 1);
    return customHybrid(Number(own[1]), m) ? make(Number(own[1]), Math.round(m)) : null;
  }
  // Por el nombre solo si no ha puesto una distancia de carrera a pie
  const text = /^(|otra|híbrida|hibrida)$/.test(d.trim()) ? all : d;
  if (/deka\s*strong/.test(text)) return null; // no se corre
  const hit = HYBRID_OPTIONS.find((o) => text.includes(o.value.toLowerCase()));
  return hit ? make(hit.n, hit.m) : null;
}

/**
 * Ritmo orientativo de los tramos (s/km), del más rápido al más lento. Parte del ritmo que aguantaría corriendo
 * seguido un esfuerzo parecido y deja hasta un 8 % por la fatiga de las estaciones.
 */
export function hybridPace(f: HybridFormat, vdot: number): { fast: number; slow: number } {
  const ref = f.total >= 6000 ? 21097.5 : f.total >= 4000 ? 15000 : 10000;
  const fast = timeFor(ref, vdot) / (ref / 1000);
  return { fast, slow: fast * 1.08 };
}
