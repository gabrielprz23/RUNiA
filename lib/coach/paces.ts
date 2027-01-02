// Ritmos de entrenamiento calculados (no los inventa la IA). Salen de su forma actual (VDOT, la misma de la estimación
// de carrera) con las intensidades de Daniels. Sin dependencias de servidor.
import { clockText, timeFor } from "../predict";

export interface TrainingPaces {
  vdot: number;
  /** Segundos por km, del más lento al más rápido. */
  regenerativo: [number, number]; suave: [number, number]; umbral: [number, number];
  maraton: number; media: number; diez: number; cinco: number; tres: number;
}

/** Ritmo (s/km) al que se corre a esa fracción del VO2máx. */
function paceAt(vdot: number, fraction: number): number {
  const c = 4.6 + fraction * vdot, v = (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * c)) / (2 * 0.000104);
  return 60000 / v;
}
const race = (m: number, vdot: number) => timeFor(m, vdot) / (m / 1000);

export function trainingPaces(vdot: number): TrainingPaces | null {
  if (!(vdot >= 20 && vdot <= 88)) return null;
  return {
    vdot,
    regenerativo: [paceAt(vdot, 0.57), paceAt(vdot, 0.64)], suave: [paceAt(vdot, 0.62), paceAt(vdot, 0.73)], umbral: [paceAt(vdot, 0.86), paceAt(vdot, 0.9)],
    maraton: race(42195, vdot), media: race(21097.5, vdot), diez: race(10000, vdot), cinco: race(5000, vdot), tres: race(3000, vdot),
  };
}

const r5 = (s: number) => Math.round(s / 5) * 5;
const range = ([a, b]: [number, number]) => `${clockText(r5(a))}-${clockText(r5(b))}/km`;
const one = (s: number) => `${clockText(Math.round(s))}/km`;

/** Para el entrenador. */
export function pacesText(p: TrainingPaces): string {
  return [
    `Regenerativo: ${range(p.regenerativo)} · Rodaje y tirada larga (Z2): ${range(p.suave)} · Umbral: ${range(p.umbral)}`,
    `Ritmo de maratón: ${one(p.maraton)} · de media: ${one(p.media)} · de 10K: ${one(p.diez)} · de 5K: ${one(p.cinco)} · de 3K: ${one(p.tres)}`,
    "Son sus ritmos de HOY, en llano y sin calor: las sesiones se montan con estos, no con los de su tiempo objetivo (ese solo en las series a ritmo de carrera de la fase específica, si está a su alcance). En cuestas y rectas cortas manda la sensación, no el ritmo.",
  ].join("\n");
}

/** Zonas de FC a partir de sus límites (Z1..Z5). */
export function zonesText(floors: number[] | null | undefined, max: number | null | undefined): string {
  if (!floors || floors.length < 5 || floors.some((x) => !(x > 50 && x < 230))) return "";
  return `Zonas de FC de su reloj: ${floors.slice(0, 5).map((f, i) => `Z${i + 1} ${f}-${i < 4 ? floors[i + 1] - 1 : max ?? "máx"}`).join(" · ")} ppm.`;
}
