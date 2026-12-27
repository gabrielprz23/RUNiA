// Convierte los pasos de una sesión de RUNiA al formato de texto de Intervals.icu (que luego va a Garmin).
// Sin dependencias de servidor para poder probarlo.

export interface Step { tipo?: string; duracion?: string | null; distancia?: string | null; objetivo?: string | null; veces?: number; pasos?: Step[] }

/** Una sesión de un solo bloque (un rodaje, una tirada) es un "Rodaje", aunque venga como calentamiento o enfriamiento. */
export function normalizeSteps<T extends Step>(steps: T[] | null | undefined): T[] {
  if (!Array.isArray(steps)) return [];
  if (steps.length === 1 && ["calentamiento", "enfriamiento", "recuperacion"].includes((steps[0].tipo ?? "").toLowerCase())) {
    return [{ ...steps[0], tipo: "rodaje" }];
  }
  return steps;
}

const num = (s: string) => Number(s.replace(",", "."));

/** "15 min" → "15m", "90 s" → "90s", "1:30" → "90s", "1 h" → "1h". */
export function fmtDuration(d: string | number | null | undefined): string | null {
  const s = String(d ?? "").toLowerCase().trim();
  if (!s) return null;
  let m = s.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    const secs = m[3] != null ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
    return secs % 60 === 0 ? `${secs / 60}m` : `${secs}s`;
  }
  let total = 0;
  let found = false;
  for (const x of s.matchAll(/(\d+(?:[.,]\d+)?)\s*(h|hora|horas|min|mins|minutos?|m(?![a-z])|'|s|seg|segundos?|")/g)) {
    const v = num(x[1]);
    const u = x[2];
    found = true;
    if (u.startsWith("h")) total += v * 3600;
    else if (u.startsWith("s") || u === '"') total += v;
    else total += v * 60;
  }
  if (!found) {
    m = s.match(/^(\d+(?:[.,]\d+)?)$/);
    if (!m) return null;
    total = num(m[1]) * 60;
  }
  total = Math.round(total);
  if (total <= 0) return null;
  if (total % 3600 === 0) return `${total / 3600}h`;
  return total % 60 === 0 ? `${total / 60}m` : `${total}s`;
}

/** "800 m" → "800mtr", "1,5 km" → "1.5km", "2 km" → "2km". En Intervals.icu "m" son MINUTOS: los metros van como "mtr". */
export function fmtDistance(d: string | number | null | undefined): string | null {
  const s = String(d ?? "").toLowerCase().trim();
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*(km|k\b|kilómetros?|kilometros?|m\b|mts?|metros?)?/);
  if (!m) return null;
  const v = num(m[1]);
  if (!(v > 0)) return null;
  const unit = m[2] ?? (v >= 50 ? "m" : "km");
  if (unit.startsWith("k")) return `${+v.toFixed(2)}km`;
  return v >= 1000 && v % 100 === 0 ? `${+(v / 1000).toFixed(2)}km` : `${Math.round(v)}mtr`;
}

const PACE = /(\d{1,2}:\d{2})\s*(?:[-–a]\s*(\d{1,2}:\d{2}))?\s*(?:min)?\s*\/\s*km/i;
const toSec = (p: string) => { const [a, b] = p.split(":").map(Number); return a * 60 + b; };

/** Ritmo del objetivo, del más lento al más rápido (formato de Intervals.icu). */
export function paceTarget(obj: string | null | undefined): string | null {
  const m = (obj ?? "").match(PACE);
  if (!m) return null;
  if (!m[2]) return `${m[1]}/km Pace`;
  const [slow, fast] = toSec(m[1]) >= toSec(m[2]) ? [m[1], m[2]] : [m[2], m[1]];
  return slow === fast ? `${slow}/km Pace` : `${slow}-${fast}/km Pace`;
}

/** FC del objetivo en % de la máxima: "140-150 ppm" → "73-78% HR", "<145 ppm" → "65-75% HR". */
export function hrTarget(obj: string | null | undefined, maxHr: number): string | null {
  const s = (obj ?? "").toLowerCase();
  const pct = (b: number) => Math.round((b / maxHr) * 100);
  let m = s.match(/(\d{2,3})\s*[-–a]\s*(\d{2,3})\s*(?:ppm|lpm|bpm)/);
  if (m) { const a = pct(Number(m[1])), b = pct(Number(m[2])); return `${Math.min(a, b)}-${Math.max(a, b)}% HR`; }
  m = s.match(/[<≤]\s*(\d{2,3})\s*(?:ppm|lpm|bpm)/);
  if (m) { const b = pct(Number(m[1])); return `${b - 10}-${b}% HR`; }
  m = s.match(/(\d{2,3})\s*(?:ppm|lpm|bpm)/);
  if (m) { const b = pct(Number(m[1])); return `${b - 3}-${b + 2}% HR`; }
  return null;
}

const kind = (t?: string) => (t ?? "").toLowerCase();
const EASY = new Set(["recuperacion", "descanso"]);

/** Paso sin ritmo dentro de una sesión por ritmo: zona por tipo (relativa a su ritmo umbral). */
function fallbackPace(t: string, obj: string): string {
  if (EASY.has(t) || /andar|caminar|parad/i.test(obj)) return "Z1 Pace";
  if (/suave|trote|easy|regenerat/i.test(obj) || t === "calentamiento" || t === "enfriamiento" || t === "rodaje") return "Z2 Pace";
  return "Z3 Pace";
}
function fallbackHr(t: string): string {
  if (EASY.has(t)) return "Z1 HR";
  if (t === "calentamiento" || t === "enfriamiento" || t === "rodaje") return "Z2 HR";
  return "Z3 HR";
}

function flat(steps: Step[]): Step[] {
  return steps.flatMap((s) => (kind(s.tipo) === "repetir" && Array.isArray(s.pasos) ? s.pasos : [s]));
}

/**
 * Texto de la sesión para Intervals.icu. Garmin solo admite una métrica por sesión:
 * si hay algún ritmo, toda la sesión va por ritmo; si no, por FC.
 */
export interface FormatOpts { labels?: boolean; headers?: boolean; /** Tipo de paso para Garmin (calentamiento, fuerte, recuperación…). */ intensity?: boolean; /** Metros como fracción de km (0.4km). */ kmOnly?: boolean }

export function stepsToIntervals(steps: Step[], maxHr = 192, opts: FormatOpts = {}): string | null {
  const { labels = true, headers = true, intensity = false, kmOnly = false } = opts;
  if (!Array.isArray(steps) || !steps.length) return null;
  steps = normalizeSteps(steps);
  const all = flat(steps);
  const mode: "pace" | "hr" = all.some((s) => paceTarget(s.objetivo)) ? "pace" : all.some((s) => hrTarget(s.objetivo, maxHr)) ? "hr" : "pace";

  const line = (s: Step): string => {
    const t = kind(s.tipo);
    const obj = s.objetivo ?? "";
    const raw = stepLength(s);
    // Sin medida: el paso acaba al pulsar la vuelta (como dice la app), no a los 5 minutos
    const len = !raw ? "press lap 10m" : kmOnly && raw.endsWith("mtr") ? `${+(parseFloat(raw) / 1000).toFixed(3)}km` : raw;
    const target = mode === "pace" ? paceTarget(obj) ?? fallbackPace(t, obj) : hrTarget(obj, maxHr) ?? fallbackHr(t);
    const label = { calentamiento: "Calentamiento", enfriamiento: "Enfriamiento", recuperacion: "Recuperación", descanso: "Descanso", carrera: "Carrera", intervalo: "Carrera", rodaje: "Rodaje" }[t] ?? "";
    const kindTag = t === "calentamiento" ? "warmup" : t === "enfriamiento" ? "cooldown" : EASY.has(t) ? "recovery" : "active";
    return `- ${labels && label ? `${label} ` : ""}${len} ${target}${intensity ? ` intensity=${kindTag}` : ""}`;
  };

  const out: string[] = [];
  steps.forEach((s, i) => {
    const t = kind(s.tipo);
    if (t === "repetir" && Array.isArray(s.pasos) && s.pasos.length) {
      out.push("", `${Math.max(1, Math.round(s.veces ?? 1))}x`, ...s.pasos.map(line), "");
    } else if (headers && t === "calentamiento" && i === 0) {
      out.push("Warmup", line(s), "");
    } else if (headers && t === "enfriamiento" && i === steps.length - 1) {
      out.push("", "Cooldown", line(s));
    } else {
      out.push(line(s));
    }
  });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Lo que dura un paso. A veces el entrenador pone la distancia en "duracion" ("8 km") o el tiempo en
 * "distancia" ("10 min"): se mira lo que dice cada campo, no solo dónde está.
 */
export function stepLength(s: Step): string | null {
  const looksDist = (v: unknown) => /\d\s*(km|k\b|kil[oó]metro|metros?\b|mts?\b)/i.test(String(v ?? ""));
  const looksTime = (v: unknown) => /\d\s*(min|h\b|hora|seg|s\b|'|")|^\s*\d+:\d{2}/i.test(String(v ?? ""));
  if (s.distancia != null && String(s.distancia).trim() && !looksTime(s.distancia)) { const d = fmtDistance(s.distancia); if (d) return d; }
  if (looksDist(s.duracion)) { const d = fmtDistance(s.duracion); if (d) return d; }
  return fmtDuration(s.duracion) ?? (looksTime(s.distancia) ? fmtDuration(s.distancia) : null);
}

/** Formatos a probar, del más completo al más sencillo, por si Intervals.icu no entiende alguno. */
export const FORMAT_VARIANTS: FormatOpts[] = [
  { labels: true, headers: true, intensity: true },
  { labels: true, headers: true, kmOnly: true },
  { labels: false, headers: true, kmOnly: true },
  { labels: false, headers: false, kmOnly: true },
];
