import { isEasyStep, stepsText, type StepsView, type PlanStep } from "./laps";
// Métricas que calcula la app (no la IA) para que el análisis sea preciso y profundo
import type { Split } from "./types";

interface Series { t: number[]; tm?: number[]; brk?: boolean[]; d?: (number | null)[]; alt?: (number | null)[]; hr: (number | null)[]; pace: (number | null)[]; cad: (number | null)[] }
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
export function metricsText(opts: { sport: string; series?: Series | null; zones?: Zones | null; splits?: Split[] | null; similar?: Similar[]; current?: { pace: number | null; hr: number | null }; steps?: StepsView | null; stepsSource?: "workout" | "manual"; pasos?: PlanStep[] | null; shape?: Shape | null; pattern?: Pattern | null }): string {
  const out: string[] = [];
  const { sport, series, zones, splits, similar, current, steps } = opts;
  if (steps?.rows.length) {
    out.push(`${opts.stepsSource === "manual" ? "Vueltas manuales" : "PASOS DEL ENTRENO (del reloj, agrupados por paso; compara cada parte con SU objetivo y, si hay repeticiones iguales, unas con otras)"}:\n${stepsText(steps)}`);
  }
  const shape = opts.shape ?? sessionShape({ splits, pasos: opts.pasos, steps, series }), running = sport === "running", hills = opts.pattern === "hills";
  const varied = running && (shape.varied || opts.pattern === "varied" || hills), progressive = running && !varied && opts.pattern === "progressive";
  // La deriva solo dice algo si el ritmo pedido fue el mismo todo el rato
  const oneEffort = running && !varied && !progressive && opts.pattern !== "blocks" && opts.pattern !== "free" && opts.pattern !== "race" && !(shape.parts && new Set(shape.parts.map((p) => p.label)).size > 1);
  const isGym = sport === "hybrid" || sport === "crossfit";

  if (zones && zones.seconds.some((x) => x > 0)) {
    const tot = zones.seconds.reduce((a, b) => a + b, 0);
    out.push(`Tiempo en zonas de FC: ${zones.seconds.map((x, i) => `Z${i + 1} ${Math.round((x / tot) * 100)}%`).join(", ")} (límites ${zones.floors.join("/")} ppm).`);
  }
  if (series && oneEffort) {
    const d = decoupling(series);
    if (d) {
      const verdict = d.pct > 8 ? "alto: el pulso se dispara para el mismo ritmo (fatiga, calor, deshidratación o ritmo por encima de su base aeróbica)" : d.pct > 5 ? "moderado: algo de deriva al final" : d.pct < -3 ? "negativo: acabó más eficiente (progresó el ritmo con pulso controlado)" : "bajo: muy buena estabilidad aeróbica";
      out.push(`Deriva cardiaca (desacople ritmo:pulso) ${d.pct}% → ${verdict}. 1.ª mitad ${fmtPace(d.first.pace)}/km a ${d.first.hr} ppm; 2.ª mitad ${fmtPace(d.second.pace)}/km a ${d.second.hr} ppm.`);
    }
  }
  if (splits?.length) {
    if (splits[0].kind === "tramo") {
      const all = splits.filter((s) => s.distance_m >= 300), pace = (s: Split) => s.duration_s / (s.distance_m / 1000);
      const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
      // El primero, si va mucho más lento, es el calentamiento; y solo se comparan tramos de distancia parecida
      const warm = all.length >= 3 && pace(all[0]) > mid(all.slice(1).map(pace)) * 1.12;
      const rest = warm ? all.slice(1) : all, m = mid(rest.map((s) => s.distance_m)), full = rest.filter((s) => Math.abs(s.distance_m - m) <= m * 0.25);
      if (full.length >= 2) {
        const p = full.map(pace);
        const deg = Math.round(((p[p.length - 1] - p[0]) / p[0]) * 1000) / 10;
        const h0 = full[0].avg_hr, h1 = full[full.length - 1].avg_hr;
        out.push(`Tramos de carrera${full.length < all.length ? ` de distancia parecida (~${Math.round(m / 50) * 50} m, ${full.length} de ${all.length}${warm ? "; el primero parece el calentamiento" : ""})` : ""}: del primero al último el ritmo ${deg >= 0 ? `empeora un ${deg}%` : `mejora un ${-deg}%`} (${fmtPace(p[0])} → ${fmtPace(p[p.length - 1])}/km)${h0 && h1 ? `; FC media ${h0} → ${h1} ppm` : ""}. Tramo más rápido: ${fmtPace(Math.min(...p))}/km; más lento: ${fmtPace(Math.max(...p))}/km. Entre tramos hay estaciones: mira qué venía antes de cada uno.`);
      } else if (all.length >= 2) out.push("Los tramos de carrera son de distancias distintas: no compares su ritmo entre sí.");
    } else if (running) {
      const vs = splitsVsPlan(splits, shape, hills);
      if (vs) out.push(vs.text);
      if (varied && !vs) out.push(`Parciales por km: ${splits.map((x) => `${x.n}: ${fmtPace(x.duration_s / (x.distance_m / 1000))}`).join(", ")}. OJO: es una sesión con CAMBIOS DE RITMO (fartlek, series, rectas…). Los km lentos incluyen las recuperaciones, que son parte del entreno: prohibido decir que en esos km se frenó, aflojó o se apagó.`);
      if (shape.watchMissed) out.push("OJO: el reloj NO llevaba los cambios de esta sesión como pasos (falló al pasárselos), así que los hizo él calculándolos por su cuenta. No le reproches la estructura ni que las vueltas del reloj no cuadren con el plan; si los hizo, reconóceselo.");
      if (varied && !shape.exact && !hills) { const b = burstsText(detectBursts(series)); if (b) out.push(b); }
      if (varied) out.push("Regularidad entre los km de los cambios, km más lento, diferencia del primero al último y deriva cardiaca: NO se calculan porque en una sesión con cambios de ritmo no significan nada. No los menciones.");
      if (progressive) {
        const k = splits.filter((x) => x.distance_m >= 400), n = Math.floor(k.length / 3), third = (xs: Split[]) => xs.reduce((a, x) => a + x.duration_s, 0) / (xs.reduce((a, x) => a + x.distance_m, 0) / 1000);
        if (n >= 1) out.push(`PROGRESIVO, ritmo por tercios: ${[k.slice(0, n), k.slice(n, k.length - n), k.slice(-n)].map((x) => `${fmtPace(third(x))}/km`).join(" → ")}. Acelerar y que suba el pulso es lo pedido: no hables de irregularidad ni de deriva.`);
      }
      const free = opts.pattern === "free";
      const st = progressive || free ? null : splitStats(vs ? vs.mainSplits : varied || opts.pattern === "blocks" ? [] : splits);
      if (st) {
        out.push(`${vs ? "Regularidad SOLO del bloque principal del plan (la parte continua, sin series, recuperaciones, calentamiento ni enfriamiento)" : "Regularidad de parciales"}: variación ${st.cv}% (${st.cv < 2.5 ? "muy regular" : st.cv < 5 ? "regular" : st.trend <= -12 ? "fue de menos a más" : "irregular"}). Km más rápido: ${st.fastest.n} a ${fmtPace(st.fastest.duration_s / (st.fastest.distance_m / 1000))}; más lento: ${st.slowest.n} a ${fmtPace(st.slowest.duration_s / (st.slowest.distance_m / 1000))}. Del primer al último km: ${st.trend >= 12 ? `+${st.trend} s/km (se fue apagando)` : st.trend <= -12 ? `${st.trend} s/km (progresó)` : `${st.trend > 0 ? "+" : ""}${st.trend} s/km (parejo: es una diferencia normal)`}.`);
      }
    }
  }
  const climb = running ? climbText(series) : null;
  if (climb) out.push(climb);
  if (series && (running || isGym)) {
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
    out.push(`Sesiones parecidas recientes (mismo tipo y distancia similar): ${lines.join("; ")}.${trend}${varied ? " (Su ritmo medio de hoy incluye las recuperaciones: no lo compares con el de un rodaje.)" : ""}`);
  }
  return out.join("\n") || "(sin métricas adicionales)";
}

// ── Qué tocaba en cada km ───────────────────────────────────────────────────────
// En un fartlek, unas series o unas rectas, el ritmo cambia A PROPÓSITO: un km lento puede ser justo el que
// lleva más recuperación. Aquí se sitúa cada parte de la sesión (con las vueltas reales del reloj o, si no hay,
// con el plan) para que el análisis nunca tome un descanso por un bajón.

export type Pattern = "steady" | "progressive" | "blocks" | "varied" | "hills" | "free" | "race";
type PartKind = "warmup" | "easy" | "rest" | "fast" | "main" | "cooldown" | "varied";
export interface Part { from: number; to: number; kind: PartKind; label: string; rep: boolean }
/** watchMissed = el plan llevaba cambios y el reloj no: los hizo por su cuenta. */
export interface Shape { varied: boolean; parts: Part[] | null; exact: boolean; watchMissed?: boolean }

/** Km con desnivel de verdad: cuesta arriba se va más lento sin haber aflojado. */
export function climbText(s?: Series | null): string | null {
  if (!s?.alt || !s.d) return null;
  const km = new Map<number, { up: number; down: number }>();
  let ref: number | null = null;
  s.alt.forEach((a, i) => {
    const d = s.d![i];
    if (a == null || d == null) return;
    if (ref == null) { ref = a; return; }
    const diff = a - ref;
    if (Math.abs(diff) < 2) return; // ruido del altímetro
    const k = Math.floor(d) + 1, x = km.get(k) ?? { up: 0, down: 0 };
    if (diff > 0) x.up += diff; else x.down -= diff;
    km.set(k, x); ref = a;
  });
  const hard = [...km.entries()].filter(([, x]) => Math.abs(x.up - x.down) >= 10 || x.up >= 15).sort((a, b) => a[0] - b[0]);
  if (!hard.length) return null;
  return `Km con desnivel: ${hard.map(([k, x]) => `km ${k} ${[x.up >= 5 ? `+${Math.round(x.up)}` : "", x.down >= 5 ? `−${Math.round(x.down)}` : ""].filter(Boolean).join("/")} m`).join(", ")}. Subiendo se va más lento y bajando más rápido con el mismo esfuerzo: en esos km mira el pulso, no el ritmo.`;
}

const isRest = (t?: string) => ["recuperacion", "descanso"].includes((t ?? "").toLowerCase());
const VARIED_TEXT = /fartlek|\bseries?\b|intervalo|interval|cambios?\s+de\s+ritmo|cuestas|\brectas\b|30\s*[/-]\s*30|\d+\s*[x×]\s*\(?\d|pir[aá]mide|escalera/i;
const RACE_TEXT = /\bcross\b(?!\s*(fit|training))|marat[oó]n|\bmedia\b|san silvestre|carrera popular|hyrox/i;
/** ¿El plan o el nombre dicen que era una sesión con cambios de ritmo? */
export function isVaried(text?: string | null, pasos?: PlanStep[] | null): boolean {
  return !!pasos?.some((s) => (s.tipo ?? "").toLowerCase() === "repetir" || isRest(s.tipo)) || VARIED_TEXT.test(text ?? "");
}

function secsOf(s?: string | null): number | null {
  const t = (s ?? "").toLowerCase().replace(/,/g, ".").replace(/''|”|″/g, '"').replace(/’|′/g, "'");
  const c = t.match(/^\s*(?:(\d+):)?(\d+):(\d{2})\s*(?:h|min)?\s*$/);
  if (c) return Number(c[1] ?? 0) * 3600 + Number(c[2]) * 60 + Number(c[3]);
  let sum = 0;
  for (const m of t.matchAll(/([\d.]+)\s*(horas?|h\b|minutos?|mins?\b|m\b|'|segundos?|segs?\b|s\b|")/g)) sum += Number(m[1]) * (m[2][0] === "h" ? 3600 : m[2][0] === "m" || m[2] === "'" ? 60 : 1);
  const tail = t.match(/\d\s*(?:'|min\w*)\s*(\d{1,2})\s*$/); // 1'30
  return sum ? sum + (tail ? Number(tail[1]) : 0) : null;
}
function metersOf(s?: string | null): number | null {
  const m = (s ?? "").toLowerCase().replace(",", ".").match(/([\d.]+)\s*(km|metros|m)\b/);
  return m ? Number(m[1]) * (m[2] === "km" ? 1000 : 1) : null;
}

const TIPO_LABEL: Record<string, string> = { calentamiento: "calentamiento", enfriamiento: "enfriamiento", recuperacion: "recuperación", descanso: "recuperación", rodaje: "rodaje", carrera: "parte principal" };
const kindOfTipo = (t: string, rep: boolean): PartKind => (t === "calentamiento" ? "warmup" : t === "enfriamiento" ? "cooldown" : isRest(t) ? "rest" : rep ? "fast" : t === "rodaje" ? "easy" : "main");

/** El plan colocado sobre lo que corrió: los pasos por distancia avanzan metros y los pasos por tiempo, segundos (sus parciales dicen dónde estaba en cada momento). */
export function planParts(kms: Split[], pasos?: PlanStep[] | null): Part[] | null {
  if (!pasos?.length || !kms.length) return null;
  const D = [0], T = [0];
  for (const k of kms) { D.push(D[D.length - 1] + k.distance_m); T.push(T[T.length - 1] + k.duration_s); }
  const conv = (X: number[], Y: number[], x: number) => {
    let i = 1; while (i < X.length - 1 && x > X[i]) i++;
    return Y[i - 1] + ((x - X[i - 1]) * (Y[i] - Y[i - 1])) / (X[i] - X[i - 1] || 1);
  };
  const flat: { s: PlanStep; rep: boolean; easy: boolean }[] = [];
  for (const s of pasos) {
    if ((s.tipo ?? "").toLowerCase() === "repetir" && Array.isArray(s.pasos)) for (let i = 0; i < Math.min(80, Math.max(1, Number(s.veces) || 1)); i++) for (const c of s.pasos) flat.push({ s: c, rep: true, easy: isEasyStep(c, s.pasos) });
    else flat.push({ s, rep: false, easy: isRest(s.tipo) });
  }
  // Una escalera o una combinada vienen sin "repetir": lo que va pegado a una recuperación es una repetición más
  const loose = flat.map((x, i) => !x.rep && (x.easy || ((x.s.tipo ?? "").toLowerCase() === "carrera" && (flat[i - 1]?.easy || flat[i + 1]?.easy))));
  flat.forEach((x, i) => { if (loose[i]) x.rep = true; });
  const out: Part[] = [], end = D[D.length - 1];
  let at = 0;
  for (let i = 0; i < flat.length && at < end - 30; i++) {
    const { s, rep, easy } = flat[i], tipo = (s.tipo ?? "").toLowerCase(), m = metersOf(s.distancia), sec = m == null ? secsOf(s.duracion) : null;
    const known = m != null || sec != null;
    // Un paso "libre" (hasta pulsar el botón): si es el último llega al final; si no, de ahí en adelante ya no se puede situar
    const to = m != null ? at + m : sec != null ? conv(T, D, conv(D, T, at) + sec) : end;
    const kind = known || i === flat.length - 1 ? (easy ? "rest" : kindOfTipo(tipo, rep)) : "varied";
    const goal = s.objetivo ? s.objetivo.split("·")[0].trim() : "";
    out.push({ from: at, to: Math.min(to, end), kind, rep, label: kind === "varied" ? "cambios de ritmo (no se sabe el punto exacto)" : rep ? (kind === "rest" ? (/ejercicio/i.test(goal) ? "ejercicios" : "recuperación") : "fuerte") : `${TIPO_LABEL[tipo] ?? tipo}${goal ? (/\d:\d\d/.test(goal) ? ` a ${goal}` : ` (${goal})`) : ""}` });
    at = to;
    if (!known) break;
  }
  return out.length > 1 ? out : null;
}

/** Lo mismo, pero con lo que marcó el reloj paso a paso (exacto). */
function watchParts(view: StepsView | null | undefined): Part[] | null {
  const rows = view?.rows.filter((r) => r.distance_m > 0) ?? [];
  if (rows.length < 3 || rows.every((r) => r.kind === "other")) return null;
  let at = 0;
  // "Carrera" pegada a una pausa: es una repetición (escalera, combinada) si va a ritmo de repetición; si va suave, es rodaje
  const beside = rows.filter((r, i) => r.kind === "active" && r.speed && (r.name.startsWith("Serie") || rows[i - 1]?.kind === "rest" || rows[i + 1]?.kind === "rest")).map((r) => r.speed!);
  const top = Math.max(0, ...beside);
  return rows.map((r, i) => {
    const rep = r.name.startsWith("Serie") || r.kind === "rest" || (r.kind === "active" && (r.speed ?? 0) >= top * 0.8 && (rows[i - 1]?.kind === "rest" || rows[i + 1]?.kind === "rest"));
    const kind: PartKind = r.kind === "warmup" ? "warmup" : r.kind === "cooldown" ? "cooldown" : r.kind === "rest" ? "rest" : rep ? "fast" : "main";
    const p = { from: at, to: at + r.distance_m, kind, rep, label: kind === "rest" ? "recuperación" : kind === "fast" ? "fuerte" : kind === "main" ? `parte principal${r.target ? ` a ${r.target}/km` : ""}` : r.name.toLowerCase() };
    at = p.to;
    return p;
  });
}

/** ¿El ritmo sube y baja una y otra vez? (fartlek por libre, sin plan ni vueltas) */
export function alternates(s?: Series | null): boolean {
  if (!s) return false;
  const tm = s.tm ?? s.t, pts = tm.map((t, i) => ({ t, p: s.pace[i] })).filter((x): x is { t: number; p: number } => !!x.p && x.p < 720 && x.t > 300);
  if (pts.length < 40) return false;
  const smooth = pts.map((x, i) => { const w = pts.slice(Math.max(0, i - 1), i + 2); return { t: x.t, p: w.reduce((a, b) => a + b.p, 0) / w.length }; });
  const med = [...smooth].map((x) => x.p).sort((a, b) => a - b)[Math.floor(smooth.length / 2)];
  let state = 0, since = 0, flips = 0;
  for (const x of smooth) {
    const now = x.p < med * 0.94 ? 1 : x.p > med * 1.06 ? -1 : 0;
    if (!now || now === state) continue;
    if (state && x.t - since >= 25) flips++;
    state = now; since = x.t;
  }
  return flips >= 6;
}

const lapsAlternate = (view?: StepsView | null) => {
  const v = (view?.rows ?? []).filter((r) => r.kind === "other" && r.speed && r.duration_s >= 20).map((r) => r.speed!);
  let flips = 0, dir = 0;
  for (let i = 1; i < v.length; i++) { const d = v[i] / v[i - 1] > 1.08 ? 1 : v[i] / v[i - 1] < 0.92 ? -1 : 0; if (d && dir && d !== dir) flips++; if (d) dir = d; }
  return flips >= 4;
};

export interface Burst { from: number; dur: number; pace: number; hr: number | null }
/** Partes rápidas que se ven en su propio ritmo (cuando no hay vueltas del reloj que las separen). */
export function detectBursts(s?: Series | null): Burst[] {
  if (!s) return [];
  const tm = s.tm ?? s.t, v = s.pace.map((p) => (p && p < 900 ? 1000 / p : 0.9));
  if (v.length < 60) return [];
  // Umbral que mejor separa "rápido" de "suave" (Otsu)
  const xs = [...v].sort((a, b) => a - b), total = xs.reduce((a, b) => a + b, 0);
  let best = 0, cut = 0, acc = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    acc += xs[i];
    const n0 = i + 1, n1 = xs.length - n0, m0 = acc / n0, m1 = (total - acc) / n1, between = n0 * n1 * (m0 - m1) ** 2;
    if (between > best && xs[i + 1] > xs[i]) { best = between; cut = (xs[i] + xs[i + 1]) / 2; }
  }
  const raw: { a: number; b: number }[] = [];
  v.forEach((x, i) => { if (x <= cut) return; const last = raw[raw.length - 1]; if (last && (last.b === i - 1 || tm[i] - tm[last.b] < 9)) last.b = i; else raw.push({ a: i, b: i }); });
  const mean = (a: number, b: number, f: (i: number) => number | null) => { const l: number[] = []; for (let i = a; i <= b; i++) { const x = f(i); if (x != null) l.push(x); } return l.length ? l.reduce((p, q) => p + q, 0) / l.length : null; };
  const segs = raw.map(({ a, b }) => ({ a, b, from: a ? (tm[a - 1] + tm[a]) / 2 : tm[a], to: b < tm.length - 1 ? (tm[b] + tm[b + 1]) / 2 : tm[b] })).filter((x) => x.to - x.from >= 14);
  if (segs.length < 4) return [];
  const fast = segs.map((x) => mean(x.a, x.b, (i) => v[i])!), slow = mean(segs[0].a, segs[segs.length - 1].b, (i) => (v[i] <= cut ? v[i] : null));
  // Diferencia de verdad (no las ondulaciones de un rodaje) y duraciones parecidas entre sí
  const f = fast.reduce((a, b) => a + b, 0) / fast.length, durs = segs.map((x) => x.to - x.from).sort((a, b) => a - b), mid = durs[Math.floor(durs.length / 2)];
  if (!slow || f / slow < 1.12 || mid > 12 * 60) return [];
  return segs.map((x, i) => ({ from: x.from, dur: x.to - x.from, pace: 1000 / fast[i], hr: mean(x.a, x.b, (k) => s.hr[k]) })).filter((x) => x.dur >= mid * 0.4);
}
export function burstsText(b: Burst[]): string | null {
  if (b.length < 4) return null;
  const t = (x: number) => (x >= 60 ? fmtPace(x) + " min" : `${Math.round(x)} s`), gaps = b.slice(1).map((x, i) => x.from - (b[i].from + b[i].dur));
  return `CAMBIOS QUE SE VEN EN SU RITMO (los separa la app; tiempos aproximados): ${b.length} partes rápidas. ${b.map((x, i) => `${i + 1}) ${t(x.dur)} a ${fmtPace(x.pace)}/km${x.hr ? ` FC ${Math.round(x.hr)}` : ""}`).join("; ")}. Entre ellas, unos ${t(avg(gaps) ?? 0)} suaves. Compáralas ENTRE SÍ para ver si mantuvo; ese es el dato que vale en esta sesión.`;
}

export function sessionShape(o: { splits?: Split[] | null; pasos?: PlanStep[] | null; steps?: StepsView | null; text?: string | null; series?: Series | null }): Shape {
  const kms = (o.splits ?? []).filter((s) => s.kind !== "tramo"), watch = watchParts(o.steps), plan = planParts(kms, o.pasos);
  // Si el plan llevaba cambios y las vueltas del reloj no los tienen, el reloj no sirve de guía: manda el plan
  const watchMissed = !!watch && !watch.some((p) => p.rep) && (!!plan?.some((p) => p.rep) || isVaried(o.text, o.pasos));
  let parts = watchMissed ? (plan?.some((p) => p.rep) ? plan : watch) : watch ?? plan;
  // Se sabe que hubo cambios pero no dónde: la parte principal es "de cambios", nunca un bloque continuo que juzgar
  if (parts && !parts.some((p) => p.rep) && isVaried(o.text, null)) parts = parts.map((p) => (p.kind === "main" ? { ...p, kind: "varied" as const, label: "cambios de ritmo (fuerte y suave)" } : p));
  const varied = !!parts?.some((p) => p.rep || p.kind === "varied") || isVaried(o.text, o.pasos) || lapsAlternate(o.steps)
    // Por libre y sin plan: lo dice su propio ritmo (una carrera con cuestas también sube y baja, y ahí sí se juzga)
    || (!o.pasos?.length && !RACE_TEXT.test(o.text ?? "") && alternates(o.series));
  return { varied, parts, exact: !!watch && !watchMissed, watchMissed };
}

/** Qué parte de la sesión cae en cada km. Devuelve el texto para el entrenador y los km "limpios" del bloque continuo principal (si lo hay). */
export function splitsVsPlan(splits: Split[], shape: Shape, hills = false): { text: string; mainSplits: Split[] } | null {
  const kms = splits.filter((s) => s.kind !== "tramo"), lay = shape.parts;
  if (!lay || kms.length < 2) return null;
  // La regularidad solo tiene sentido en una parte continua: nunca donde se alternan fuerte y recuperación
  const size = new Map<string, number>();
  for (const l of lay) if (!l.rep && (l.kind === "main" || l.kind === "easy")) size.set(l.label, (size.get(l.label) ?? 0) + l.to - l.from);
  const main = [...size.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  let at = 0;
  const clean: Split[] = [];
  const lines = kms.map((s) => {
    const from = at, to = at + s.distance_m; at = to;
    const mix = new Map<string, number>();
    for (const l of lay) { const d = Math.min(to, l.to) - Math.max(from, l.from); if (d > 0) mix.set(l.label, (mix.get(l.label) ?? 0) + d); }
    const known = [...mix.values()].reduce((a, b) => a + b, 0);
    if (s.distance_m - known > 60) mix.set("después de lo planificado", s.distance_m - known);
    // Sin las vueltas del reloj no se sabe cuánto hubo de cada cosa en ese km: se dice que va mezclado y ya está
    if (!shape.exact) { const reps = ["fuerte", "recuperación", "ejercicios"].filter((l) => mix.has(l)); if (reps.length > 1) { const d = reps.reduce((a, l) => a + mix.get(l)!, 0); reps.forEach((l) => mix.delete(l)); mix.set(`cambios (${reps.join(" y ")} mezclados)`, d); } }
    const big = [...mix.entries()].filter(([, d]) => d >= 50);
    if (big.length === 1 && big[0][0] === main && (!clean.length || clean[clean.length - 1].n === s.n - 1)) clean.push(s);
    return `km ${s.n} (${fmtPace(s.duration_s / (s.distance_m / 1000))}): ${big.map(([l, d]) => (big.length === 1 || !shape.exact ? l : `${Math.round((d / s.distance_m) * 100)} % ${l}`)).join(" + ")}`;
  });
  return {
    mainSplits: clean,
    text: `QUÉ TOCABA EN CADA KM (${shape.exact ? "según las vueltas del reloj, exacto" : "según el plan, aproximado"}): ${lines.join("; ")}.` +
      (hills ? " Son CUESTAS: subiendo el ritmo es lento aunque vaya a tope, y la bajada es la recuperación. No juzgues ninguno de esos km por su ritmo." : shape.varied ? " Es una sesión con CAMBIOS DE RITMO: un km lento es el que lleva más recuperación, y uno rápido, el que lleva más parte fuerte. Eso es HACERLO BIEN." : "") +
      " El calentamiento, las recuperaciones y el enfriamiento van lentos POR DISEÑO, y lo fuerte, rápido: prohibido decir que en esos km se frenó, aflojó, se apagó o se aceleró." +
      (shape.varied ? " Para juzgar la parte fuerte, compara unas repeticiones con otras (si las tienes), nunca km con km." : " Dentro de una misma parte sí puedes comparar sus km; entre partes distintas, no."),
  };
}
