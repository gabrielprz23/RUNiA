import type { Split } from "./types";

/** Distancias de las mejores marcas (metros). */
export const BEST_DISTANCES: { key: string; label: string; m: number }[] = [
  { key: "1k", label: "1 km", m: 1000 },
  { key: "5k", label: "5 km", m: 5000 },
  { key: "10k", label: "10 km", m: 10000 },
  { key: "21k", label: "Media maratón", m: 21097.5 },
  { key: "42k", label: "Maratón", m: 42195 },
];

/**
 * Mejor tiempo para cubrir `target` metros dentro de una actividad, con sus parciales por km.
 * Ventana deslizante sobre los parciales; el último trozo se prorratea. null si no llega a esa distancia.
 */
export function bestEffort(splits: Split[] | null | undefined, target: number): number | null {
  const s = (splits || []).filter((x) => (x.kind ?? "km") === "km" && x.distance_m > 0 && x.duration_s > 0);
  const total = s.reduce((a, x) => a + x.distance_m, 0);
  if (total < target * 0.995) return null;
  let best: number | null = null;
  for (let i = 0; i < s.length; i++) {
    let d = 0, t = 0;
    for (let j = i; j < s.length; j++) {
      if (d + s[j].distance_m >= target) {
        const part = (target - d) / s[j].distance_m;
        const time = t + s[j].duration_s * part;
        if (best == null || time < best) best = time;
        break;
      }
      d += s[j].distance_m;
      t += s[j].duration_s;
    }
  }
  // Sin parciales pero con la distancia justa (una carrera), vale el tiempo total prorrateado
  return best;
}
