// Revisa el paso a paso de una sesión de running ANTES de guardarlo y de mandarlo al reloj.
// El entrenador a veces escribe "10 × 1 min fuerte / 1 min suave" como un solo paso de 20 min: aquí se convierte
// en sus repeticiones. Lo que no se puede arreglar con seguridad se devuelve como problema. Sin dependencias de servidor.
import { fmtDistance, fmtDuration, stepLength, type Step } from "./intervals-format";

/** problems = no cuadra algo (se pide al entrenador que lo corrija); blocking = así no se puede mandar al reloj. */
export interface StepsCheck { pasos: Step[]; fixed: string[]; problems: string[]; blocking: string[] }
interface Measure { distancia: string | null; duracion: string | null }
interface Pattern { n: number; work: Measure; rest: Measure | null; at: number; end: number }

const plain = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const REST = new Set(["recuperacion", "descanso"]);
const EASY = new Set(["calentamiento", "enfriamiento"]);
const TIPOS: Record<string, string> = {
  calentamiento: "calentamiento", calentar: "calentamiento", warmup: "calentamiento", enfriamiento: "enfriamiento", "vuelta a la calma": "enfriamiento", cooldown: "enfriamiento", soltar: "enfriamiento",
  recuperacion: "recuperacion", recuperar: "recuperacion", trote: "recuperacion", pausa: "recuperacion", descanso: "descanso", carrera: "carrera", intervalo: "carrera", serie: "carrera", cambio: "carrera", recta: "carrera", cuesta: "carrera", rodaje: "rodaje", rodar: "rodaje",
  repetir: "repetir", repeticion: "repetir", repeticiones: "repetir", bloque: "repetir", series: "repetir",
};

// ---------- Medidas ----------

const M = String.raw`(\d+(?:[.,]\d+)?)\s*(km|kilometros?|mts?\b|metros?|m\b|min(?:utos?)?\b|mins\b|'|′|’|segundos?|segs?\b|s\b|"|″|”)(?:\s*(?:y\s*)?(\d{1,2})\s*(?:segundos?|segs?\b|s\b|"|″|”))?`;
function measure(v: string, u: string, extra?: string): Measure {
  const x = Number(v.replace(",", "."));
  if (/^k/.test(u)) return { distancia: `${v} km`, duracion: null };
  if (u === "m" || /^(mt|metro)/.test(u)) return { distancia: `${v} m`, duracion: null };
  if (/^min|^mins|'|′|’/.test(u)) return { distancia: null, duracion: extra ? `${Math.round(x * 60 + Number(extra))} s` : `${v} min` };
  return { distancia: null, duracion: `${v} s` };
}
/** Segundos (a ritmo supuesto si va por distancia) para comparar tamaños. */
function secs(s: Measure | Step | null | undefined, pace = 330): number | null {
  const l = s ? stepLength(s as Step) : null;
  if (!l) return null;
  const v = parseFloat(l);
  if (l.endsWith("km")) return v * pace;
  if (/[a-z]*mtr$/.test(l)) return (v / 1000) * pace;
  return v * (l.endsWith("h") ? 3600 : l.endsWith("m") ? 60 : 1);
}

const COUNT = String.raw`(\d{1,2})(?:\s*(?:-|a|o)\s*(\d{1,2}))?\s*(?:[x×]|(?:cambios?|repeticiones|repes|series|rectas|cuestas|veces|progresivos|aceleraciones|tramos)(?:\s+(?:fuertes?|rapid[oa]s?|cortas?|cortos?|progresiv[oa]s))?\s*(?:de|:|x|×)?)\s*(\()?\s*(?:de\s+)?`;
/** "10 × 1 min a tope con 1 min suave" → 10 repeticiones de 1 min con 1 min de recuperación. */
export function readPattern(text: string | null | undefined): Pattern | null {
  const t = plain(text).replace(/(\d)\s*:\s*(\d\d)\s*(min\b)?(?!\s*\/|\s*-|\d)/g, (_, a, b) => `${Number(a) * 60 + Number(b)} s`);
  const head = new RegExp(COUNT + M, "i").exec(t);
  const bare = head ? null : new RegExp(COUNT + String.raw`(\d{3,4})(?!\d|\s*[:/])`, "i").exec(t); // "5 × 1000"
  const h = head ?? bare;
  if (!h) return null;
  const n = Number(h[1]);
  if (n < 2 || n > 40) return null;
  const work = head ? measure(h[4], h[5], h[6]) : { distancia: `${h[4]} m`, duracion: null };
  const end = h.index + h[0].length;
  // Lo que sigue en la misma frase; un paréntesis con otra repetición dentro (3 × (5 × 500)) no es un patrón simple
  const tail = t.slice(end).split(/[.;\n]|\by luego\b|\bdespues\b|\bmas\b/)[0].slice(0, 110);
  if (new RegExp(COUNT + String.raw`\d`, "i").test(tail.split(")")[0]) && h[3]) return null;
  let rest: Measure | null = null;
  for (const m of tail.matchAll(new RegExp(M, "gi"))) {
    const before = tail.slice(Math.max(0, m.index - 22), m.index), after = tail.slice(m.index + m[0].length, m.index + m[0].length + 26);
    if (/^\s*\/\s*km/.test(after) || /\d\s*:\s*$/.test(before)) continue; // es un ritmo
    if (/(\bcon|\/|\+|\by|,|\brec\w*\.?:?|\bpausas?|\bdescansos?|\btrote)\s*(\w+\s+){0,3}\(?$/.test(before) || /suave|trot|recup|descans|andando|pausa|parad|floj|entre/.test(after)) { rest = measure(m[1], m[2], m[3]); break; }
  }
  return { n, work, rest, at: h.index, end };
}

// ---------- Limpieza ----------

function clean(raw: unknown, fixed: string[], depth = 0): Step[] {
  if (!Array.isArray(raw)) return [];
  const out: Step[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>, kids = (Array.isArray(x.pasos) ? x.pasos : Array.isArray(x.steps) ? x.steps : null) as unknown[] | null;
    const veces = Math.round(Number(String(x.veces ?? x.repeticiones ?? x.reps ?? "").match(/\d+/)?.[0] ?? NaN));
    const tipo = kids?.length ? "repetir" : TIPOS[plain(x.tipo)] ?? (EASY.has(plain(x.tipo)) ? plain(x.tipo) : "carrera");
    if (tipo === "repetir" && kids?.length) {
      const inner = clean(kids, fixed, depth + 1);
      if (!inner.length) continue;
      const n = Number.isFinite(veces) && veces > 0 ? Math.min(60, veces) : 0;
      if (inner.some((c) => c.tipo === "repetir")) {
        // El reloj no admite repeticiones dentro de otras: se escriben seguidas
        fixed.push("repeticiones anidadas desplegadas");
        for (let i = 0; i < Math.min(10, Math.max(1, n)); i++) out.push(...inner.map((c) => ({ ...c })));
      } else out.push({ tipo: "repetir", veces: n, pasos: inner });
      continue;
    }
    const str = (v: unknown) => (v == null || String(v).trim() === "" ? null : String(v).trim());
    const s: Step = { tipo: tipo === "repetir" ? "carrera" : tipo, duracion: str(x.duracion), distancia: str(x.distancia), objetivo: str(x.objetivo ?? x.ritmo) };
    if (Number.isFinite(veces) && veces > 1 && stepLength(s)) { out.push({ tipo: "repetir", veces: Math.min(60, veces), pasos: [s] }); continue; }
    out.push(s);
  }
  return out;
}

/** Separa el objetivo de cada parte: "4:10-4:20/km fuerte / 6:30/km suave". */
function goals(text: string | null | undefined): { work: string | null; rest: string | null } {
  const paces = [...String(text ?? "").matchAll(/\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?\s*(?:min)?\s*\/\s*km/gi)].map((m) => m[0]);
  return { work: paces[0] ?? null, rest: paces[1] ?? null };
}
const build = (p: Pattern, g: { work: string | null; rest: string | null }): Step => ({
  tipo: "repetir", veces: p.n,
  pasos: [{ tipo: "carrera", ...p.work, objetivo: g.work ?? "fuerte" }, ...(p.rest ? [{ tipo: "recuperacion", ...p.rest, objetivo: g.rest ?? "suave" }] : [])],
});
const sizeOf = (p: Pattern) => { const w = secs(p.work, 270), r = p.rest ? secs(p.rest, 400) : 0; return w == null ? null : p.n * (w + (r ?? 0)); };
const near = (a: number | null, b: number | null, tol: number) => a != null && b != null && Math.abs(a - b) <= Math.max(a, b) * tol;
const say = (m: Measure) => m.distancia ?? m.duracion ?? "?";
const reps = (steps: Step[]) => steps.filter((s) => s.tipo === "repetir");

/** Limpia, repara lo que se pueda con seguridad y dice lo que no cuadra. */
export function checkSteps(input: { title?: string | null; details?: string | null; pasos: unknown; duracion_min?: unknown; distancia_km?: unknown }): StepsCheck {
  const fixed: string[] = [], problems: string[] = [], blocking: string[] = [];
  let steps = clean(input.pasos, fixed);
  if (!steps.length) return { pasos: [], fixed, problems, blocking };

  // 1) Un paso que en realidad describe repeticiones ("20 min" con objetivo "10 × 1 min fuerte / 1 min suave")
  steps = steps.flatMap((s) => {
    if (s.tipo === "repetir") return [s];
    const text = [s.duracion, s.distancia, s.objetivo].filter(Boolean).join(" · "), p = readPattern(text);
    if (!p) return [s];
    const g = goals(text);
    fixed.push(`${p.n} × ${say(p.work)} estaba escrito como un solo paso`);
    return [build(p, g)];
  });

  // 2) Lo que dicen el título y la descripción frente a los pasos
  const said = readPattern(input.title) ?? readPattern(input.details), full = readPattern(input.details);
  const pat = said && !said.rest && full?.rest && full.n === said.n ? full : said;
  const alternates = () => reps(steps).length > 0 || steps.filter((s) => REST.has(s.tipo!)).length >= 2;
  if (pat && !alternates()) {
    const body = steps.map((s, i) => ({ s, i, t: secs(s) })).filter((x) => !EASY.has(x.s.tipo!) && !REST.has(x.s.tipo!)), total = sizeOf(pat);
    const g = goals([body.map((b) => b.s.objetivo).join(" ")].join(" "));
    const twin = body.find((b) => near(b.t, total, 0.3)) ?? (body.length === 1 && body[0].s.tipo === "carrera" ? body[0] : null);
    if (twin) { steps.splice(twin.i, 1, build(pat, g)); fixed.push(`el bloque de ${stepLength(twin.s) ?? "?"} son ${pat.n} × ${say(pat.work)}${pat.rest ? ` con ${say(pat.rest)} de recuperación` : ""}`); }
    else {
      const last = steps.findIndex((s, i) => i > 0 && s.tipo === "enfriamiento");
      steps.splice(last > 0 ? last : steps.length, 0, build(pat, { work: null, rest: null }));
      fixed.push(`faltaban los ${pat.n} × ${say(pat.work)}`);
    }
  }

  // 3) Cada repetición: veces, medida y recuperación
  const list = reps(steps);
  for (const r of list) {
    const kids = r.pasos!, work = kids.filter((k) => !REST.has(k.tipo!)), rest = kids.filter((k) => REST.has(k.tipo!));
    if (!r.veces || r.veces < 2) {
      if (pat && list.length === 1) { r.veces = pat.n; fixed.push(`${pat.n} repeticiones (no lo decía)`); }
      else if (!r.veces) { r.veces = 1; blocking.push("una repetición no dice cuántas veces"); }
    }
    for (const k of kids) if (!stepLength(k)) {
      const m = new RegExp(M, "i").exec(plain(k.objetivo).replace(/\d{1,2}:\d{2}(\s*[-–]\s*\d{1,2}:\d{2})?\s*(min)?\s*\/\s*km/g, ""));
      const from = m ? measure(m[1], m[2], m[3]) : pat && list.length === 1 ? (REST.has(k.tipo!) ? pat.rest : work.length === 1 ? pat.work : null) : null;
      if (from) { Object.assign(k, from); fixed.push(`medida de un paso: ${say(from)}`); }
    }
    if (!rest.length && work.length === 1 && pat?.rest && list.length === 1) { kids.push({ tipo: "recuperacion", ...pat.rest, objetivo: "suave" }); fixed.push(`recuperación de ${say(pat.rest)}`); }
    // Medida imposible: la repetición lleva el tiempo de todo el bloque (10 × 20 min en vez de 10 × 1 min)
    if (pat && list.length === 1 && work.length === 1) {
      const a = secs(work[0], 270), b = secs(pat.work, 270);
      if (a != null && b != null && !near(a, b, 0.25)) {
        if (near(a, sizeOf(pat), 0.3) || a > b * 3) { Object.assign(work[0], pat.work); fixed.push(`cada repetición es de ${say(pat.work)}`); }
        else problems.push(`el texto dice repeticiones de ${say(pat.work)} y los pasos, de ${stepLength(work[0])}`);
      }
      if (r.veces !== pat.n && r.veces! > 1) problems.push(`el texto dice ${pat.n} repeticiones y los pasos, ${r.veces}`);
    }
    if ((r.veces ?? 1) >= 4 && work.some((k) => (secs(k) ?? 0) > 16 * 60)) blocking.push(`${r.veces} repeticiones de más de 16 min no tienen sentido`);
  }

  // 4) Pasos sin medida y tamaño total
  steps.forEach((s, i) => { for (const k of s.pasos ?? [s]) if (!stepLength(k) && !(i === steps.length - 1 && !s.pasos)) blocking.push(`el paso "${k.tipo}" no dice cuánto dura`); });
  if (/fartlek|\d\s*[x×]\s*\d|series|cambios de ritmo|cuestas/.test(plain(input.title)) && !alternates()) blocking.push("el título habla de cambios de ritmo y los pasos no los llevan");
  const total = steps.reduce((a, s) => a + (s.tipo === "repetir" ? (s.veces ?? 1) * s.pasos!.reduce((b, k) => b + (secs(k) ?? 0), 0) : secs(s) ?? 0), 0);
  const min = Number(input.duracion_min), km = Number(input.distancia_km);
  if (total > 5 * 3600) blocking.push("la sesión sale de más de 5 horas");
  else if (min > 0 && !near(total / 60, min, 0.4) && !(km > 0 && near(total, km * 340, 0.35))) problems.push(`los pasos suman unos ${Math.round(total / 60)} min y la sesión es de ${min}`);
  return { pasos: steps, fixed: [...new Set(fixed)], problems: [...new Set([...blocking, ...problems])], blocking: [...new Set(blocking)] };
}

// ---------- ¿Ha llegado igual al reloj? ----------

/** Medida de cada paso ya desplegado: segundos o metros. */
function spread(steps: Step[]): { s?: number; m?: number }[] {
  const one = (s: Step) => { const l = stepLength(s); if (!l) return {}; const v = parseFloat(l); return l.endsWith("km") ? { m: v * 1000 } : l.endsWith("mtr") ? { m: v } : { s: v * (l.endsWith("h") ? 3600 : l.endsWith("m") ? 60 : 1) }; };
  return steps.flatMap((s) => (s.tipo === "repetir" && s.pasos ? Array.from({ length: s.veces ?? 1 }, () => s.pasos!.map(one)).flat() : [one(s)]));
}
type Doc = { reps?: number; steps?: Doc[]; duration?: number; distance?: number };
const spreadDoc = (d: Doc[]): Doc[] => d.flatMap((x) => (Array.isArray(x.steps) && (x.steps.length || x.reps) ? Array.from({ length: Math.min(80, Math.max(1, x.reps ?? 1)) }, () => spreadDoc(x.steps!)).flat() : [x]));
const mmss = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}${s % 60 ? `:${String(Math.round(s % 60)).padStart(2, "0")}` : ""} min` : `${Math.round(s)} s`);

/** Compara lo que se mandó con lo que Intervals.icu entendió. null = no se puede saber. */
export function sameOnWatch(steps: Step[], doc: unknown): { ok: boolean | null; why: string | null } {
  if (!Array.isArray(doc)) return { ok: null, why: null };
  const got = spreadDoc(doc as Doc[]), want = spread(steps);
  if (got.length && !got.some((g) => g.duration || g.distance)) return { ok: null, why: null };
  if (got.length !== want.length) return { ok: false, why: `${want.length} pasos en la app y ${got.length} en el reloj` };
  for (let i = 0; i < want.length; i++) {
    const w = want[i], g = got[i];
    if (w.s && !g.distance && g.duration && Math.abs(g.duration - w.s) > 3) return { ok: false, why: `paso ${i + 1}: ${mmss(w.s)} en la app y ${mmss(g.duration)} en el reloj` };
    if (w.m && !g.distance && g.duration && Math.abs(g.duration - w.m * 60) < 5) return { ok: false, why: `paso ${i + 1}: ${w.m} m han llegado como minutos` };
    if (w.m && g.distance && !near(g.distance, w.m, 0.03) && !near(g.distance * 1000, w.m, 0.03)) return { ok: false, why: `paso ${i + 1}: ${w.m} m en la app y ${g.distance} en el reloj` };
  }
  return { ok: true, why: null };
}

/** La sesión en una línea: "20 min · 10 × (1 min + 1 min) · 10 min". */
export function stepsLine(steps: Step[]): string {
  const one = (s: Step) => (s.distancia && fmtDistance(s.distancia) ? s.distancia : s.duracion && fmtDuration(s.duracion) ? s.duracion : "libre");
  return steps.map((s) => (s.tipo === "repetir" && s.pasos ? `${s.veces} × (${s.pasos.map(one).join(" + ")})` : one(s))).join(" · ");
}
