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

/** Historial importado (Strava…): un resumen por actividad y las mejores marcas ya calculadas. */
export interface ImportedHistory {
  source: string;
  generated: string;
  activities: { d: string; s: string; n: string; m: number; t: number; e: number; hr?: number }[];
  bests: Record<string, { t: number; d: string; n: string }>;
}

/** Strava guarda el pádel, el hybrid y las clases como "Entrenamiento": el nombre dice qué era de verdad. */
export function historySport(sport: string, name: string | null | undefined): string {
  const n = name ?? "";
  if (/p[aá]del/i.test(n)) return "padel";
  if (/cross ?fit|\bwod\b/i.test(n)) return "crossfit";
  if (/hybrid|h[ií]brid|hyrox/i.test(n)) return "hybrid";
  return sport === "hybrid" ? "other" : sport;
}

/** Valida y limpia un historial subido (viene de un archivo: no fiarse de su forma). */
export function cleanHistory(raw: unknown): ImportedHistory | null {
  const h = raw as Partial<ImportedHistory> | null;
  if (!h || !Array.isArray(h.activities)) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const activities = h.activities
    .filter((a) => a && date.test(String(a.d)) && typeof a.s === "string")
    .slice(0, 20000)
    .map((a) => ({ d: String(a.d), s: historySport(String(a.s).slice(0, 20), String(a.n || "")), n: String(a.n || "").slice(0, 80), m: Math.max(0, Number(a.m) || 0), t: Math.max(0, Number(a.t) || 0), e: Math.max(0, Number(a.e) || 0), ...(a.hr ? { hr: Number(a.hr) } : {}) }));
  const bests: ImportedHistory["bests"] = {};
  for (const k of BEST_DISTANCES.map((b) => b.key)) {
    const b = (h.bests || {})[k];
    if (b && Number(b.t) > 0 && date.test(String(b.d))) bests[k] = { t: Number(b.t), d: String(b.d), n: String(b.n || "").slice(0, 80) };
  }
  return { source: String(h.source || "importado").slice(0, 20), generated: String(h.generated || ""), activities, bests };
}
