import type { Wellness } from "./types";

export interface Checkin { piernas: number; animo: number; at: string } // 1 (fatal) - 5 (genial)

export type Level = "verde" | "ambar" | "rojo" | "sin_datos";

export interface Readiness {
  level: Level;
  score: number;
  reasons: string[];   // lo que empeora el estado
  positives: string[]; // lo que está bien
  advice: string;
  summary: string;     // explicación en lenguaje normal de por qué estás así
  streakBad: number;   // días seguidos en ámbar/rojo (incluido hoy)
  /** Nota de recuperación 0-100 (baremo fijo, ver recoveryScore). null si no hay datos. */
  nota: number | null;
  notaParts: { label: string; value: number; weight: number }[];
  metrics: {
    hrv: number | null; hrvBase: number | null; hrvSd?: number | null;
    rhr: number | null; rhrBase: number | null;
    sleepH: number | null; sleepScore: number | null;
    bb: number | null;
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function sd(xs: number[]): number | null {
  if (xs.length < 5) return null;
  const m = mean(xs)!;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}
const nums = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Busca un número en el resumen de VFC de Garmin, también dentro de "baseline". */
function rawHrv(day: Wellness | undefined, ...keys: string[]): number | null {
  const h = day?.raw?.hrv;
  if (!h || typeof h !== "object") return null;
  const b = (h as Record<string, unknown>).baseline ?? (h as Record<string, unknown>).hrvBaseline;
  for (const k of keys) {
    const v = num((h as Record<string, unknown>)[k]) ?? (b && typeof b === "object" ? num((b as Record<string, unknown>)[k]) : null);
    if (v != null) return v;
  }
  return null;
}

export interface HrvTrend {
  status: string;               // LOW / POOR / UNBALANCED / BALANCED...
  weekly: number | null;        // media de 7 días
  low: number | null;           // rango base (equilibrado)
  high: number | null;
  direction: "arriba" | "abajo" | null; // fuera de rango, ¿por dónde?
}

/** Lee el estado de VFC de Garmin y averigua si un "desequilibrado" es por arriba o por abajo. */
export function hrvTrend(day: Wellness | undefined, prev: Wellness[]): HrvTrend {
  const status = (day?.hrv_status || "").toUpperCase();
  const last7 = nums([...prev.slice(-6), ...(day ? [day] : [])].map((w) => w.hrv_last_night));
  const weeklyRaw = day?.hrv_weekly_avg ?? rawHrv(day, "weeklyAvg") ?? mean(last7);
  const weekly = weeklyRaw != null ? Math.round(weeklyRaw) : null;
  let low = rawHrv(day, "balancedLow", "baselineBalancedLow", "baselineLow");
  let high = rawHrv(day, "balancedUpper", "baselineBalancedUpper", "baselineHigh", "baselineUpper");
  if (low == null || high == null) { low = null; high = null; }

  let direction: HrvTrend["direction"] = null;
  if (weekly != null && low != null && high != null) {
    direction = weekly > high ? "arriba" : weekly < low ? "abajo" : null;
  }
  if (!direction && status === "UNBALANCED" && weekly != null) {
    // Sin rango de Garmin: lo comparamos con tus noches de antes de esta semana
    const base = mean(nums(prev.slice(0, -6).slice(-21).map((w) => w.hrv_last_night)));
    if (base != null) direction = weekly >= base ? "arriba" : "abajo";
  }
  return { status, weekly, low: low != null ? Math.round(low) : null, high: high != null ? Math.round(high) : null, direction };
}

/** Puntúa un día concreto comparándolo con los días anteriores. Más puntos = peor. */
function scoreDay(day: Wellness | undefined, prev: Wellness[], checkin: Checkin | null) {
  const reasons: string[] = [];
  const positives: string[] = [];
  let score = 0;
  let signals = 0;

  const hrvPrev7 = nums(prev.slice(-7).map((w) => w.hrv_last_night));
  const hrvPrev30 = nums(prev.map((w) => w.hrv_last_night));
  const hrvBase = mean(hrvPrev7);
  const hrvSd = sd(hrvPrev30) ?? (hrvBase ? hrvBase * 0.1 : null);
  const hrv = day?.hrv_last_night ?? null;
  const trend = hrvTrend(day, prev);
  let nightLow = false;
  let nightOk = false;
  if (hrv != null && hrvBase != null && hrvSd) {
    signals++;
    const z = (hrv - hrvBase) / hrvSd;
    if (z < -1) { score += 2; nightLow = true; reasons.push(`VFC baja (${hrv} ms; lo normal en ti, ~${Math.round(hrvBase)})`); }
    else if (z < -0.5) { score += 1; nightLow = true; reasons.push(`VFC algo baja (${hrv} ms vs ~${Math.round(hrvBase)})`); }
    else nightOk = true;
  }

  // Estado de Garmin: compara la media de 7 días con tu rango base (~3 semanas).
  // "Desequilibrado" puede ser por arriba o por abajo; solo por abajo es un aviso.
  const wk = trend.weekly != null ? ` (media semanal ${trend.weekly} ms` + (trend.low != null && trend.high != null ? `, tu base ${trend.low}-${trend.high})` : ")") : "";
  if (trend.status === "LOW" || trend.status === "POOR" || (trend.status === "UNBALANCED" && trend.direction === "abajo")) {
    score += 1;
    if (nightLow) reasons[reasons.length - 1] += `, y tu media semanal también está por debajo de tu base`;
    else reasons.push(`VFC de la semana por debajo de tu base${wk}`);
  } else if (trend.status === "UNBALANCED" && trend.direction === "arriba") {
    if (nightOk) positives.push(`VFC por encima de lo habitual, típico en descarga${trend.weekly != null ? ` (media ${trend.weekly} ms` + (trend.low != null ? `, base ${trend.low}-${trend.high})` : ")") : ""}`);
  } else if (trend.status === "UNBALANCED") {
    // No sabemos hacia dónde: lo dejamos como nota suave, sin sumar
    if (nightOk) positives.push(`VFC de anoche normal (${hrv} ms)`);
    reasons.push("El estado semanal de VFC en Garmin sale desequilibrado");
  } else if (nightOk) {
    positives.push(`VFC en tu rango (${hrv} ms)`);
  }

  const rhrBase = mean(nums(prev.slice(-7).map((w) => w.resting_hr)));
  const rhr = day?.resting_hr ?? null;
  if (rhr != null && rhrBase != null) {
    signals++;
    const d = rhr - rhrBase;
    if (d >= 5) { score += 2; reasons.push(`FC en reposo alta (${rhr}, +${Math.round(d)} sobre tu media)`); }
    else if (d >= 3) { score += 1; reasons.push(`FC en reposo algo alta (${rhr}, +${Math.round(d)})`); }
    else positives.push(`FC en reposo normal (${rhr})`);
  }

  const sleepH = day?.sleep_seconds ? day.sleep_seconds / 3600 : null;
  const sleepScore = day?.sleep_score ?? null;
  if (sleepH != null || sleepScore != null) {
    signals++;
    if ((sleepH != null && sleepH < 5) || (sleepScore != null && sleepScore < 45)) { score += 2; reasons.push(`Has dormido muy poco${sleepH ? ` (${sleepH.toFixed(1).replace(".", ",")} h)` : ""}`); }
    else if ((sleepH != null && sleepH < 6.25) || (sleepScore != null && sleepScore < 60)) { score += 1; reasons.push(`Sueño flojo${sleepH ? ` (${sleepH.toFixed(1).replace(".", ",")} h${sleepScore ? `, nota ${sleepScore}` : ""})` : ""}`); }
    else positives.push(`Buen sueño${sleepH ? ` (${sleepH.toFixed(1).replace(".", ",")} h)` : ""}`);
  }

  const bb = day?.body_battery_high ?? null;
  if (bb != null) {
    signals++;
    if (bb < 35) { score += 1; reasons.push(`Body Battery bajo (máx. ${bb})`); }
    else if (bb >= 70) positives.push(`Body Battery alto (${bb})`);
  }

  if (checkin) {
    signals++;
    if (checkin.piernas <= 2) { score += 2; reasons.push("Dices que traes las piernas cargadas"); }
    else if (checkin.piernas >= 4) positives.push("Piernas frescas");
    if (checkin.animo <= 2) { score += 1; reasons.push("Ánimo bajo hoy"); }
  }

  return { score, reasons, positives, signals, metrics: { hrv, hrvBase: hrvBase != null ? Math.round(hrvBase) : null, hrvSd: hrvSd ?? null, rhr, rhrBase: rhrBase != null ? Math.round(rhrBase) : null, sleepH: sleepH != null ? Math.round(sleepH * 10) / 10 : null, sleepScore, bb } };
}

const clamp = (x: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, x));
/** Interpola linealmente entre puntos [x, y] ordenados por x. */
function curve(x: number, pts: [number, number][]): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return pts[pts.length - 1][1];
}

/**
 * Nota de recuperación 0-100. Cada dato se puntúa de 0 a 100 frente a LO NORMAL EN TI y se hace la media ponderada
 * con los que haya: VFC 35 % · sueño 30 % · FC en reposo 20 % · Body Battery 15 % (+ cómo dices que estás, 15 %).
 */
export function recoveryScore(m: Readiness["metrics"], checkin: Checkin | null): { nota: number | null; parts: Readiness["notaParts"] } {
  const parts: Readiness["notaParts"] = [];
  if (m.hrv != null && m.hrvBase != null) {
    const sdv = m.hrvSd || m.hrvBase * 0.1;
    const z = (m.hrv - m.hrvBase) / sdv;
    parts.push({ label: "VFC", weight: 35, value: curve(z, [[-2.5, 5], [-2, 20], [-1, 55], [-0.5, 80], [0, 95], [1, 100]]) });
  }
  if (m.sleepH != null || m.sleepScore != null) {
    const byH = m.sleepH != null ? curve(m.sleepH, [[4, 10], [5, 35], [6, 60], [7, 82], [8, 100]]) : null;
    const v = byH != null && m.sleepScore != null ? (byH + m.sleepScore) / 2 : byH ?? m.sleepScore!;
    parts.push({ label: "Sueño", weight: 30, value: v });
  }
  if (m.rhr != null && m.rhrBase != null) {
    parts.push({ label: "FC en reposo", weight: 20, value: curve(m.rhr - m.rhrBase, [[-3, 100], [0, 92], [3, 65], [5, 45], [8, 15]]) });
  }
  if (m.bb != null) parts.push({ label: "Body Battery", weight: 15, value: clamp(m.bb) });
  if (checkin) parts.push({ label: "Cómo dices que estás", weight: 15, value: (((checkin.piernas + checkin.animo) / 2 - 1) / 4) * 100 });
  const w = parts.reduce((a, p) => a + p.weight, 0);
  if (parts.length < 2 || !w) return { nota: null, parts };
  const nota = Math.round(parts.reduce((a, p) => a + p.value * p.weight, 0) / w);
  return { nota, parts: parts.map((p) => ({ ...p, value: Math.round(p.value) })) };
}

const levelOf = (score: number): Level => (score >= 4 ? "rojo" : score >= 2 ? "ambar" : "verde");

/**
 * wellness: días ordenados por fecha ascendente, el último es hoy (si hay datos de hoy).
 * Una mala noche suelta no cambia el entreno; varios días seguidos, sí.
 */
export function computeReadiness(wellness: Wellness[], today: string, checkin: Checkin | null): Readiness {
  const idx = wellness.findIndex((w) => w.date === today);
  const day = idx >= 0 ? wellness[idx] : undefined;
  const prev = (idx >= 0 ? wellness.slice(0, idx) : wellness).slice(-30);
  const s = scoreDay(day, prev, checkin);

  if (s.signals < 2) {
    return { level: "sin_datos", score: 0, reasons: [], positives: s.positives, summary: "Todavía no tengo tus datos de esta noche.", advice: "Abre la app de tu reloj para que sincronice, o dime cómo vienes con el botón de abajo.", streakBad: 0, nota: null, notaParts: [], metrics: s.metrics };
  }

  let level = levelOf(s.score);
  // Racha: días anteriores también en ámbar/rojo
  let streakBad = level === "verde" ? 0 : 1;
  if (streakBad) {
    for (let k = (idx >= 0 ? idx : wellness.length) - 1; k >= Math.max(0, wellness.length - 5); k--) {
      const d = scoreDay(wellness[k], wellness.slice(Math.max(0, k - 30), k), null);
      if (d.signals >= 2 && levelOf(d.score) !== "verde") streakBad++;
      else break;
    }
  }
  // Una noche mala aislada (solo el sueño) no pasa de ámbar
  if (level === "rojo" && streakBad === 1 && s.reasons.length === 1) level = "ambar";

  const advice =
    level === "verde"
      ? "Todo en orden: entrena según el plan."
      : level === "ambar"
        ? streakBad >= 2
          ? "Varios días algo por debajo de tus valores habituales. Puedes seguir el plan; si el entreno se hace cuesta arriba, ya sabes por qué."
          : "Algún indicador por debajo de lo habitual. No cambia nada: entrena según el plan."
        : streakBad >= 2
          ? "Varios días con la recuperación baja. Si te notas bien, sigue el plan; si no, es buen momento para mover la sesión exigente."
          : "Recuperación baja, pero es un solo día. Puedes entrenar según el plan: quizá las sensaciones no sean las mejores.";

  // no tocar siglas como VFC o FC
  const lower = (x: string) => (/^[A-ZÁÉÍÓÚ][a-záéíóúñ]/.test(x) && !/^Body Battery/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x);
  const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
  const summary =
    level === "verde"
      ? s.positives.length
        ? `Estás bien: ${list(s.positives.slice(0, 3).map(lower))}.${s.reasons.length ? ` Por debajo de lo habitual: ${lower(s.reasons[0])}.` : ""}`
        : "No veo nada raro en tus datos."
      : `${level === "rojo" ? "Recuperación baja" : "Recuperación parcial"}: ${list(s.reasons.slice(0, 3).map(lower))}.${s.positives.length ? ` A favor: ${lower(s.positives[0])}.` : ""}`;

  // La nota y el semáforo no se pueden contradecir: cada color tiene su franja
  const rs = recoveryScore(s.metrics, checkin);
  const band = { verde: [70, 100], ambar: [45, 69], rojo: [0, 44] }[level as "verde" | "ambar" | "rojo"];
  const nota = rs.nota != null ? clamp(rs.nota, band[0], band[1]) : null;
  return { level, score: s.score, reasons: s.reasons, positives: s.positives, advice, summary, streakBad, nota, notaParts: rs.parts, metrics: s.metrics };
}
