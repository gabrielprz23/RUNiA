// Agrupa las vueltas del reloj en PASOS del entreno (calentamiento, Serie 1, recuperación…)
// y les pone nombre usando el paso a paso del plan. Sin dependencias de servidor.
import type { Lap } from "./fit";

export interface PlanStep { tipo?: string; duracion?: string | null; distancia?: string | null; objetivo?: string | null; veces?: number; pasos?: PlanStep[] }
export type LapsData = { source: "workout" | "manual"; items: Lap[] } | null | undefined;

export interface StepRow {
  name: string;
  kind: Lap["kind"];
  target: string | null;          // ritmo objetivo del plan, p. ej. "5:05-5:10"
  distance_m: number;
  duration_s: number;
  avg_hr: number | null;
  max_hr: number | null;
  speed: number | null;
  step?: number | null;           // paso del entreno al que pertenece
  parts: Lap[];                   // vueltas de dentro (solo si hay más de una)
}

export interface StepsView {
  rows: StepRow[];
  series: { count: number; speed: number | null; avg_hr: number | null } | null;
  /** Si las series no son todas iguales (escalera, 100 y 400…), la media por grupos. */
  groups?: { count: number; label: string; speed: number | null; avg_hr: number | null }[] | null;
}

const lower = (s?: string) => (s ?? "").toLowerCase();
const PACE = /(\d{1,2}:\d{2})\s*(?:[-–]\s*(\d{1,2}:\d{2}))?\s*(?:min)?\s*\/\s*km/i;
function targetOf(obj?: string | null): string | null {
  const m = (obj ?? "").match(PACE);
  if (!m) return null;
  return m[2] ? `${m[1]}-${m[2]}` : m[1];
}

const REST_TIPO = ["recuperacion", "descanso"];
const midPace = (o?: string | null) => { const m = (o ?? "").match(PACE); if (!m) return null; const f = (x: string) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; }; return m[2] ? (f(m[1]) + f(m[2])) / 2 : f(m[1]); };
/** Dentro de una repetición: ¿este paso es la parte suave? Lo dice su tipo o, si van dos "carrera" seguidas (fuerte/suave), su objetivo. */
export function isEasyStep(s: PlanStep, group: PlanStep[]): boolean {
  const t = lower(s.tipo);
  if (REST_TIPO.includes(t)) return true;
  if (!group.some((x) => x !== s && !REST_TIPO.includes(lower(x.tipo)))) return false; // es la única parte que se corre
  if (t === "rodaje" || /suave|trote|trotando|f[aá]cil|c[oó]modo|andando|caminando|recupera|\bz[12]\b/i.test(s.objetivo ?? "")) return true;
  const mine = midPace(s.objetivo), best = Math.min(...group.map((x) => midPace(x.objetivo) ?? Infinity));
  return mine != null && mine > best * 1.2; // menos diferencia es otro ritmo de trabajo (p. ej. alternar por encima y por debajo del umbral)
}

type Template = { tipo: string; inRepeat: boolean; target: string | null };

/** Pasos "distintos" del plan en orden de aparición (dentro de una repetición, cada hijo es uno). */
function templates(pasos: PlanStep[]): Template[] {
  const out: Template[] = [];
  for (const s of pasos) {
    if (lower(s.tipo) === "repetir" && Array.isArray(s.pasos)) {
      for (const c of s.pasos) out.push({ tipo: isEasyStep(c, s.pasos) ? "recuperacion" : lower(c.tipo), inRepeat: true, target: targetOf(c.objetivo) });
    } else {
      out.push({ tipo: lower(s.tipo), inRepeat: false, target: targetOf(s.objetivo) });
    }
  }
  return out;
}

const KIND_OF_TIPO = (t: string): Lap["kind"] =>
  t === "calentamiento" ? "warmup" : t === "enfriamiento" ? "cooldown" : t === "recuperacion" || t === "descanso" ? "rest" : "active";

function sum(parts: Lap[]): Omit<StepRow, "name" | "kind" | "target" | "parts"> {
  const distance_m = parts.reduce((a, l) => a + l.distance_m, 0);
  const duration_s = parts.reduce((a, l) => a + l.duration_s, 0);
  const withHr = parts.filter((l) => l.avg_hr != null && l.duration_s > 0);
  const hrTime = withHr.reduce((a, l) => a + l.duration_s, 0);
  const avg_hr = hrTime ? Math.round(withHr.reduce((a, l) => a + (l.avg_hr as number) * l.duration_s, 0) / hrTime) : null;
  const maxes = parts.map((l) => l.max_hr).filter((x): x is number => x != null);
  return { distance_m, duration_s, avg_hr, max_hr: maxes.length ? Math.max(...maxes) : null, speed: duration_s > 0 && distance_m > 0 ? distance_m / duration_s : null };
}

const rowAsLap = (r: StepRow): Lap => ({ n: 0, name: r.name, kind: r.kind, distance_m: r.distance_m, duration_s: r.duration_s, avg_hr: r.avg_hr, max_hr: r.max_hr, speed: r.speed });

/** Vista por pasos: una fila por paso completo, con sus vueltas dentro para desplegar. */
export function buildSteps(laps: LapsData, pasos?: PlanStep[] | null): StepsView | null {
  if (!laps?.items.length) return null;

  if (laps.source === "manual") {
    return { rows: laps.items.map((l, i) => ({ name: `Vuelta ${i + 1}`, kind: "other", target: null, ...sum([l]), parts: [] })), series: null };
  }

  // 1) Juntar vueltas seguidas del mismo paso (el reloj parte cada paso por km si tienes la vuelta automática)
  const groups: { step: number | null; kind: Lap["kind"]; parts: Lap[] }[] = [];
  for (const l of laps.items) {
    const g = groups[groups.length - 1];
    if (g && l.step != null && g.step === l.step) g.parts.push(l);
    else groups.push({ step: l.step ?? null, kind: l.kind, parts: [l] });
  }

  // Restos al final (lo que se corre tras acabar el último paso hasta parar el reloj): van con el paso anterior
  while (groups.length > 1) {
    const last = groups[groups.length - 1];
    const t = sum(last.parts);
    if (t.distance_m >= 200 || t.duration_s >= 60) break;
    groups[groups.length - 2].parts.push(...last.parts);
    groups.pop();
  }
  // Un solo bloque (rodaje, tirada, carrera continua): la vista por pasos no aporta nada, mejor solo por km
  if (groups.length <= 1) return null;

  // 2) Qué es cada paso: el orden de aparición de cada paso distinto ↔ el paso a paso del plan
  const distinct: number[] = [];
  for (const g of groups) if (g.step != null && !distinct.includes(g.step)) distinct.push(g.step);
  const tpls = pasos?.length ? templates(pasos) : [];
  let byStep: Map<number, Template> | null = null;
  if (tpls.length && tpls.length === distinct.length) {
    const m = new Map(distinct.map((st, i) => [st, tpls[i]] as const));
    const coherent = groups.every((g) => {
      const t = g.step != null ? m.get(g.step) : undefined;
      if (!t) return true;
      if (g.kind === "warmup") return t.tipo === "calentamiento";
      if (g.kind === "cooldown") return t.tipo === "enfriamiento";
      return true;
    });
    if (coherent) byStep = m;
  }

  // Sin plan que cuadre: dentro de lo "activo", el paso más lento que se repite es la recuperación
  const slowStep = (() => {
    if (byStep) return null;
    const active = distinct.filter((st) => groups.some((g) => g.step === st && g.kind === "active"));
    if (active.length < 2) return null;
    const speedOf = (st: number) => sum(groups.filter((g) => g.step === st).flatMap((g) => g.parts)).speed ?? 0;
    return active.reduce((a, b) => (speedOf(a) <= speedOf(b) ? a : b));
  })();

  const info = groups.map((g) => {
    const t = g.step != null ? byStep?.get(g.step) : undefined;
    const kind: Lap["kind"] = t ? KIND_OF_TIPO(t.tipo) : g.step != null && g.step === slowStep ? "rest" : g.kind;
    const repeated = g.step != null && groups.filter((x) => x.step === g.step).length > 1;
    const isSerie = kind === "active" && (t ? t.inRepeat : repeated);
    return { g, t, kind, isSerie };
  });

  // 3) Nombres: Calentamiento · Serie 1, 2, 3… · Recuperación · Carrera (1, 2 si hay varios tramos) · Enfriamiento
  const plainRuns = info.filter((x) => x.kind === "active" && !x.isSerie).length;
  let serieN = 0, runN = 0;
  const rows: StepRow[] = info.map(({ g, t, kind, isSerie }) => {
    let name: string;
    if (kind === "warmup") name = "Calentamiento";
    else if (kind === "cooldown") name = "Enfriamiento";
    else if (kind === "rest") name = "Recuperación";
    else if (isSerie) name = `Serie ${++serieN}`;
    else name = plainRuns > 1 ? `Carrera ${++runN}` : "Carrera";
    return { name, kind, target: t?.target ?? null, step: g.step, ...sum(g.parts), parts: g.parts.length > 1 ? g.parts : [] };
  });

  // Lo que se corre después de acabar un paso (p. ej. 80 m tras el enfriamiento) va con ese paso
  const merged: StepRow[] = [];
  for (const r of rows) {
    const prev = merged[merged.length - 1];
    if (prev && prev.name === r.name && (r.name === "Calentamiento" || r.name === "Enfriamiento" || r.name === "Carrera")) {
      const parts = [...(prev.parts.length ? prev.parts : [rowAsLap(prev)]), ...(r.parts.length ? r.parts : [rowAsLap(r)])];
      merged[merged.length - 1] = { ...prev, ...sum(parts), parts };
    } else merged.push(r);
  }
  rows.splice(0, rows.length, ...merged);

  const series = rows.filter((r) => r.name.startsWith("Serie "));
  const lapsOf = (rs: StepRow[]) => sum(rs.flatMap((r) => (r.parts.length ? r.parts : [rowAsLap(r)])));
  const agg = series.length ? lapsOf(series) : null;
  // Series de distinta medida no se pueden promediar juntas
  const near = (x: number, y: number) => Math.abs(x - y) <= Math.max(x, y) * 0.12;
  const same: StepRow[][] = [];
  for (const r of series) {
    const g = same.find(([f]) => f.target === r.target && (f.step === r.step || Math.abs((f.speed ?? 0) - (r.speed ?? 0)) <= (r.speed ?? 0) * 0.07) && (near(f.distance_m, r.distance_m) || near(f.duration_s, r.duration_s)));
    if (g) g.push(r); else same.push([r]);
  }
  if (same.length > 1) {
    const label = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m % 1000 < 50 ? 0 : 1)} km` : `${Math.round(m / 10) * 10} m`);
    return { rows, series: null, groups: same.map((g) => { const x = lapsOf(g); return { count: g.length, label: `${label(x.distance_m / g.length)}${g[0].target ? ` (objetivo ${g[0].target})` : ""}`, speed: x.speed, avg_hr: x.avg_hr }; }) };
  }
  return { rows, series: agg && series.length > 1 ? { count: series.length, speed: agg.speed, avg_hr: agg.avg_hr } : null };
}

/** Texto para el entrenador: un paso por línea y, dentro, cada km. */
export function stepsText(view: StepsView): string {
  const fmtT = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const fmtP = (sp: number | null) => { if (!sp) return ""; const r = Math.round(1000 / sp); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}/km`; };
  const dist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);
  const lines = view.rows.map((r) => {
    const head = `- ${r.name}${r.target ? ` (objetivo ${r.target}/km)` : ""}: ${dist(r.distance_m)} en ${fmtT(r.duration_s)}${r.speed ? ` a ${fmtP(r.speed)}` : ""}${r.avg_hr ? `, FC media ${r.avg_hr}${r.max_hr ? `/máx ${r.max_hr}` : ""}` : ""}`;
    const sub = r.parts.map((p, i) => `    · parte ${i + 1}: ${dist(p.distance_m)} ${fmtT(p.duration_s)}${p.speed ? ` ${fmtP(p.speed)}` : ""}${p.avg_hr ? ` FC ${p.avg_hr}` : ""}`);
    return [head, ...sub].join("\n");
  });
  if (view.series) lines.push(`Media de las ${view.series.count} series: ${fmtP(view.series.speed)}${view.series.avg_hr ? `, FC ${view.series.avg_hr}` : ""}`);
  if (view.groups) lines.push(`No todas las series son iguales (distinta medida o distinto ritmo a propósito); compara solo las de cada grupo: ${view.groups.map((g) => `${g.count} de ~${g.label} a ${fmtP(g.speed)}${g.avg_hr ? ` (FC ${g.avg_hr})` : ""}`).join("; ")}.`);
  return lines.join("\n");
}
