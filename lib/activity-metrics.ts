import { stepsText, type StepsView, type PlanStep } from "./laps";
// Métricas que calcula la app (no la IA) para que el análisis sea preciso y profundo
import type { Split } from "./types";

interface Series { t: number[]; tm?: number[]; brk?: boolean[]; hr: (number | null)[]; pace: (number | null)[]; cad: (number | null)[] }
interface Zones { floors: number[]; seconds: number[] }

const fmtPace = (s: number) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Deriva cardiaca (desacople ritmo:pulso) entre la primera y la segunda mitad del tiempo en marcha. */
export function decoupling(s: Series): { pct: number; first: { pace: number; hr: number }; second: { pace: number; hr: number } } | null {
  const tm = s.tm ?? s.t;
  const total = tm[tm.length - 1];
  if (!total || total < 900) return null;
  const half = (from: number, to: number) => {
    const sp: number[] = [], hr: number[] = [];
    tm.forEach((t, i) => { if (t >= from && t < to && s.pace[i] && s.hr[i]) { sp.push(1000 / s.pace[i]!); hr.push(s.hr[i]!); } });
    const v = avg(sp), h = avg(hr);
    return v && h ? { speed: v, hr: h } : null;
  };
  // Se descartan los primeros 5 minutos (calentamiento del pulso)
  const start = Math.min(300, total * 0.1);
  const mid = start + (total - start) / 2;
  const a = half(start, mid), b = half(mid, total + 1);
  if (!a || !b) return null;
  const ef1 = a.speed / a.hr, ef2 = b.speed / b.hr;
  return { pct: Math.round(((ef1 - ef2) / ef1) * 1000) / 10, first: { pace: 1000 / a.speed, hr: Math.round(a.hr) }, second: { pace: 1000 / b.speed, hr: Math.round(b.hr) } };
}

export function splitStats(splits: Split[]): { cv: number; fastest: Split; slowest: Split; trend: number } | null {
  const full = splits.filter((s) => s.distance_m >= 400);
  if (full.length < 3) return null;
  const paces = full.map((s) => s.duration_s / (s.distance_m / 1000));
  const m = avg(paces)!;
  const sd = Math.sqrt(paces.reduce((a, p) => a + (p - m) ** 2, 0) / paces.length);
  const fi = paces.indexOf(Math.min(...paces)), si = paces.indexOf(Math.max(...paces));
  return { cv: Math.round((sd / m) * 1000) / 10, fastest: full[fi], slowest: full[si], trend: Math.round(paces[paces.length - 1] - paces[0]) };
}

export interface Similar { date: string; km: number; pace: number | null; hr: number | null }

/** Texto con las métricas calculadas para el entrenador. */
export function metricsText(opts: { sport: string; series?: Series | null; zones?: Zones | null; splits?: Split[] | null; similar?: Similar[]; current?: { pace: number | null; hr: number | null }; steps?: StepsView | null; stepsSource?: "workout" | "manual"; pasos?: PlanStep[] | null }): string {
  const out: string[] = [];
  const { sport, series, zones, splits, similar, current, steps } = opts;
  if (steps?.rows.length) {
    out.push(`${opts.stepsSource === "manual" ? "Vueltas manuales" : "PASOS DEL ENTRENO (del reloj, agrupados por paso; compara cada serie con su objetivo y mira si mantiene o cae entre repeticiones)"}:\n${stepsText(steps)}`);
  }
  const isGym = sport === "hybrid" || sport === "crossfit";

  if (zones && zones.seconds.some((x) => x > 0)) {
    const tot = zones.seconds.reduce((a, b) => a + b, 0);
    out.push(`Tiempo en zonas de FC: ${zones.seconds.map((x, i) => `Z${i + 1} ${Math.round((x / tot) * 100)}%`).join(", ")} (límites ${zones.floors.join("/")} ppm).`);
  }
  if (series && !isGym && sport === "running") {
    const d = decoupling(series);
    if (d) {
      const verdict = d.pct > 8 ? "alto: el pulso se dispara para el mismo ritmo (fatiga, calor, deshidratación o ritmo por encima de su base aeróbica)" : d.pct > 5 ? "moderado: algo de deriva al final" : d.pct < -3 ? "negativo: acabó más eficiente (progresó el ritmo con pulso controlado)" : "bajo: muy buena estabilidad aeróbica";
      out.push(`Deriva cardiaca (desacople ritmo:pulso) ${d.pct}% → ${verdict}. 1.ª mitad ${fmtPace(d.first.pace)}/km a ${d.first.hr} ppm; 2.ª mitad ${fmtPace(d.second.pace)}/km a ${d.second.hr} ppm.`);
    }
  }
  if (splits?.length) {
    if (splits[0].kind === "tramo") {
      const full = splits.filter((s) => s.distance_m >= 300);
      if (full.length >= 2) {
        const p = full.map((s) => s.duration_s / (s.distance_m / 1000));
        const deg = Math.round(((p[p.length - 1] - p[0]) / p[0]) * 1000) / 10;
        const h0 = full[0].avg_hr, h1 = full[full.length - 1].avg_hr;
        out.push(`Tramos de carrera: del primero al último el ritmo ${deg >= 0 ? `empeora un ${deg}%` : `mejora un ${-deg}%`} (${fmtPace(p[0])} → ${fmtPace(p[p.length - 1])}/km)${h0 && h1 ? `; FC media ${h0} → ${h1} ppm` : ""}. Tramo más rápido: ${fmtPace(Math.min(...p))}/km; más lento: ${fmtPace(Math.max(...p))}/km.`);
      }
    } else {
      const vs = splitsVsPlan(splits, opts.pasos);
      if (vs) out.push(vs.text);
      const st = splitStats(vs ? vs.mainSplits : splits);
      if (st) {
        out.push(`${vs ? "Regularidad SOLO del bloque principal del plan (sin las partes más rápidas o más lentas por diseño)" : "Regularidad de parciales"}: variación ${st.cv}% (${st.cv < 2.5 ? "muy regular" : st.cv < 5 ? "regular" : "irregular"}). Km más rápido: ${st.fastest.n} a ${fmtPace(st.fastest.duration_s / (st.fastest.distance_m / 1000))}; más lento: ${st.slowest.n} a ${fmtPace(st.slowest.duration_s / (st.slowest.distance_m / 1000))}. Del primer al último km: ${st.trend > 0 ? `+${st.trend} s/km (se fue apagando)` : st.trend < 0 ? `${st.trend} s/km (progresó)` : "igual"}.`);
      }
    }
  }
  if (series) {
    const cad = series.cad.filter((c): c is number => c != null);
    if (cad.length > 20) out.push(`Cadencia media ${Math.round(avg(cad)!)} ppm (rango ${Math.min(...cad)}-${Math.max(...cad)}).`);
  }
  if (similar?.length && current?.pace && current.hr) {
    const lines = similar.map((x) => `${x.date}: ${x.km.toFixed(1)} km${x.pace ? ` a ${fmtPace(x.pace)}/km` : ""}${x.hr ? ` y ${x.hr} ppm` : ""}`);
    const comparable = similar.filter((x) => x.pace && x.hr);
    let trend = "";
    if (comparable.length) {
      const mp = avg(comparable.map((x) => x.pace!))!, mh = avg(comparable.map((x) => x.hr!))!;
      trend = ` Frente a su media en esas sesiones: ritmo ${Math.round(current.pace - mp) <= 0 ? `${Math.abs(Math.round(current.pace - mp))} s/km más rápido` : `${Math.round(current.pace - mp)} s/km más lento`} con ${Math.round(current.hr - mh) >= 0 ? `+${Math.round(current.hr - mh)}` : Math.round(current.hr - mh)} ppm.`;
    }
    out.push(`Sesiones parecidas recientes (mismo tipo y distancia similar): ${lines.join("; ")}.${trend}`);
  }
  return out.join("\n") || "(sin métricas adicionales)";
}

// ── Parciales por km frente al paso a paso del plan ─────────────────────────────
// Un km que cae en las rectas o en una serie va más rápido A PROPÓSITO (y uno de calentamiento,
// recuperación o enfriamiento, más lento): el análisis no debe tomarlo por un fallo.

function secsOf(s?: string | null): number | null {
  const t = (s ?? "").toLowerCase().replace(",", ".");
  let m = t.match(/^(\d+):(\d{2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/([\d.]+)\s*(h|hora|horas|min|mins|minutos?|'|s|seg|segundos?|")/);
  if (!m) return null;
  const v = Number(m[1]), u = m[2];
  return u.startsWith("h") ? v * 3600 : u.startsWith("m") || u === "'" ? v * 60 : v;
}
function metersOf(s?: string | null): number | null {
  const m = (s ?? "").toLowerCase().replace(",", ".").match(/([\d.]+)\s*(km|m)\b/);
  if (!m) return null;
  return Number(m[1]) * (m[2] === "km" ? 1000 : 1);
}
function paceMid(obj?: string | null): number | null {
  const m = (obj ?? "").match(/(\d{1,2}):(\d{2})\s*(?:[-–]\s*(\d{1,2}):(\d{2}))?\s*(?:min)?\s*\/\s*km/i);
  if (!m) return null;
  const a = Number(m[1]) * 60 + Number(m[2]);
  const b = m[3] ? Number(m[3]) * 60 + Number(m[4]) : a;
  return (a + b) / 2;
}

const TIPO_LABEL: Record<string, string> = { calentamiento: "calentamiento", enfriamiento: "enfriamiento", recuperacion: "recuperación", descanso: "recuperación", rodaje: "rodaje", carrera: "parte principal" };

/** Tramos del plan en metros acumulados (aprox.: los pasos por tiempo se pasan a metros con su ritmo objetivo). */
export function planLayout(pasos?: PlanStep[] | null): { from: number; to: number; label: string; easy: boolean }[] | null {
  if (!pasos?.length) return null;
  const flat: { tipo: string; objetivo?: string | null; distancia?: string | null; duracion?: string | null; rep: string | null }[] = [];
  for (const s of pasos) {
    if ((s.tipo ?? "").toLowerCase() === "repetir" && Array.isArray(s.pasos)) {
      const n = Math.max(1, Number(s.veces) || 1);
      const work = s.pasos.find((c) => !["recuperacion", "descanso"].includes((c.tipo ?? "").toLowerCase()));
      const rec = s.pasos.find((c) => ["recuperacion", "descanso"].includes((c.tipo ?? "").toLowerCase()));
      const rep = `${n} × ${work?.distancia || work?.duracion || "serie"}${work?.objetivo ? ` a ${work.objetivo.split("·")[0].trim()}` : ""}${rec ? ` con ${rec.distancia || rec.duracion || ""} de recuperación` : ""}`;
      for (let i = 0; i < n; i++) for (const c of s.pasos) flat.push({ tipo: (c.tipo ?? "").toLowerCase(), objetivo: c.objetivo, distancia: c.distancia, duracion: c.duracion, rep });
    } else flat.push({ tipo: (s.tipo ?? "").toLowerCase(), objetivo: s.objetivo, distancia: s.distancia, duracion: s.duracion, rep: null });
  }
  const out: { from: number; to: number; label: string; easy: boolean }[] = [];
  let at = 0;
  for (const f of flat) {
    let m = metersOf(f.distancia);
    if (m == null) {
      const sec = secsOf(f.duracion), p = paceMid(f.objetivo);
      if (sec == null || p == null) return null; // no se puede situar: mejor no inventar
      m = (sec / p) * 1000;
    }
    const label = f.rep ? `series/rectas (${f.rep})` : `${TIPO_LABEL[f.tipo] ?? f.tipo}${f.objetivo ? ` a ${f.objetivo.split("·")[0].trim()}` : ""}`;
    const prev = out[out.length - 1];
    if (prev && prev.label === label) prev.to = at + m;
    else out.push({ from: at, to: at + m, label, easy: !f.rep && !["carrera"].includes(f.tipo) });
    at += m;
  }
  return out.length > 1 ? out : null;
}

/** Qué parte del plan cae en cada km. Devuelve el texto para el entrenador y los km "limpios" del bloque principal. */
export function splitsVsPlan(splits: Split[], pasos?: PlanStep[] | null): { text: string; mainSplits: Split[] } | null {
  const lay = planLayout(pasos);
  const kms = splits.filter((s) => s.kind !== "tramo");
  if (!lay || kms.length < 2) return null;
  const main = lay.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  let at = 0;
  const tagged = kms.map((s) => {
    const from = at, to = at + s.distance_m; at = to;
    const over = lay.filter((l) => l.to > from + 50 && l.from < to - 50).map((l) => l.label);
    const tag = over.length ? [...new Set(over)].join(" + ") : "después de lo planificado";
    return { s, tag, clean: over.length === 1 && over[0] === main.label };
  });
  const groups: { a: number; b: number; tag: string }[] = [];
  for (const t of tagged) {
    const g = groups[groups.length - 1];
    if (g && g.tag === t.tag) g.b = t.s.n; else groups.push({ a: t.s.n, b: t.s.n, tag: t.tag });
  }
  const text = `PARCIALES FRENTE AL PLAN (aprox., por distancia acumulada): ${groups.map((g) => `km ${g.a === g.b ? g.a : `${g.a}-${g.b}`} → ${g.tag}`).join("; ")}. ` +
    "Los km que incluyen series, rectas o cambios van más rápidos POR DISEÑO, y los de calentamiento, recuperación o enfriamiento más lentos: NO los señales como fallo ni como 'te aceleraste'. Juzga el ritmo de cada km solo frente a la parte del plan en la que cae.";
  return { text, mainSplits: tagged.filter((t) => t.clean).map((t) => t.s) };
}
