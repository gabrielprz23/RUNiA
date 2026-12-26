// Convierte las actividades del año en la historia: qué pantallas salen y qué dice cada una.
// Sin dependencias de servidor (se puede probar suelto). Cada pantalla solo sale si tiene sentido con sus datos.
import { DAY_NAMES, dayMonth, weekdayIndex } from "../dates";
import { sportLabel } from "../sports";
import type { LatLon, ReplayEvent, Slide, SportClass, Story, WAct, WRoutes } from "./types";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const WORDS = ["Cero", "Una", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez", "Once", "Doce", "Trece", "Catorce", "Quince", "Dieciséis", "Diecisiete", "Dieciocho", "Diecinueve", "Veinte"];
const PEAKS = [["Moncayo", 2314], ["Teide", 3715], ["Mont Blanc", 4806], ["Kilimanjaro", 5895], ["Aconcagua", 6961], ["Everest", 8849]] as const;
const STD = [["5k", 5000], ["10k", 10000], ["21k", 21097.5], ["42k", 42195]] as const;
const BEST_LABEL: Record<string, string> = { "1k": "1 km", "5k": "5 km", "10k": "10 km", "21k": "Media", "42k": "Maratón" };
const PIZZA_KCAL = 900;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const thousands = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const decimal = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function clockText(s: number): string {
  const x = Math.round(s), h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), ss = String(x % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
const month = (d: string) => Number(d.slice(5, 7)) - 1;
const dayOfYear = (d: string) => Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(d.slice(0, 4) + "-01-01T12:00:00Z")) / 864e5);
const isBox = (s: string) => s === "hybrid" || s === "crossfit";

// ---------- Recorridos ----------

const toKm = (p: LatLon[], o: LatLon): [number, number][] => {
  const k = Math.cos((o[0] * Math.PI) / 180) * 111.2;
  return p.map(([a, b]) => [(b - o[1]) * k, -(a - o[0]) * 111.2]);
};

/** Coloca un recorrido en la rueda del año: sale del centro y su punto más lejano apunta a la fecha. */
function onWheel(p: LatLon[], doy: number, meters: number): [number, number][] {
  const q = toKm(p, p[0]);
  const far = q.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
  const f = (140 * (0.56 + 0.44 * Math.min(1, meters / 21000))) / (Math.hypot(...far) || 1);
  const th = (doy / 365) * Math.PI * 2 - Math.PI / 2 - Math.atan2(far[1], far[0]);
  const c = Math.cos(th), s = Math.sin(th), r = (x: number) => Math.round(x * 10) / 10;
  return q.map(([x, y]) => [r((x * c - y * s) * f), r((x * s + y * c) * f)]);
}

/** El grupo más grande de salidas por (casi) el mismo sitio. */
export function sameRoute(list: { act: WAct; p: LatLon[] }[]): { act: WAct; q: [number, number][] }[] {
  if (list.length < 5) return [];
  const o = list[0].p[0];
  const R = list.map((x) => ({ act: x.act, q: toKm(x.p, o) }));
  const box = R.map(({ q }) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; });
  const one = (a: [number, number][], b: [number, number][]) => sum(a.map((x) => Math.min(...b.map((y) => Math.hypot(x[0] - y[0], x[1] - y[1]))))) / a.length;
  const near = R.map((_, i) => new Set([i]));
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    if (box[i].some((v, k) => Math.abs(v - box[j][k]) > 1.6)) continue;
    if (one(R[i].q, R[j].q) < 0.15 && one(R[j].q, R[i].q) < 0.15) { near[i].add(j); near[j].add(i); }
  }
  const best = near.reduce((a, b) => (b.size > a.size ? b : a));
  return [...best].map((i) => R[i]);
}

// ---------- Carreras ----------

const GENERIC = new Set(["media", "maraton", "medio", "carrera", "popular", "cross", "trail", "nocturna", "ciudad", "internacional", "urbana", "solidaria", "mitad"]);
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** "XXXII MEDIA SEVILLA 2026 🔝" → "Media Sevilla" */
export function raceName(raw: string): string {
  let s = raw.replace(/^[^-–]{3,40}\s[-–]\s(?=\S)/, "") // "Palos de la Frontera - …": el lugar que pone Garmin delante
    .replace(/[“”"«»]/g, "").replace(/[^\p{L}\p{N}\s\-.·/]/gu, " ").replace(/^\s*[IVXLC]+\s+(?=\S)/, "").replace(/\b20\d\d\b/g, "").replace(/\s+/g, " ").trim();
  if (s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()).replace(/ (De|Del|La|Las|Los|Y|El)(?= )/g, (c) => c.toLowerCase());
  if (s.length > 30) s = s.slice(0, 31).replace(/\s+\S*$/, "").replace(/\s+(de|del|la|las|los|y|el|en)$/i, "");
  return s.trim() || "Carrera";
}

/** Tiempo de una carrera: el de la distancia exacta si es estándar (el GPS siempre mide algo de más). */
export function raceTime(a: WAct): { t: number; km: string; key: string | null } {
  const std = STD.find(([, m]) => a.m >= m * 0.995 && a.m <= m * 1.04);
  if (!std) return { t: a.t, km: decimal(a.m / 1000), key: null };
  // Con el mejor tramo de esa distancia; si no se conoce, la parte proporcional
  const even = a.t * Math.min(1, std[1] / a.m), b = a.best?.[std[0]];
  return { t: b && b > even * 0.97 && b < even * 1.03 ? b : even, km: decimal(std[1] / 1000), key: std[0] };
}

function rematch(races: WAct[]): Extract<Slide, { t: "rematch" }> | null {
  let best: { a: WAct; b: WAct; place: string; gain: number } | null = null;
  for (let i = 0; i < races.length; i++) for (let j = i + 1; j < races.length; j++) {
    const [a, b] = [races[i], races[j]];
    if (a.s !== b.s || !a.m || Math.abs(a.m - b.m) / a.m > 0.04) continue;
    const words = new Set(plain(a.race!).split(/[^a-z]+/).filter((w) => w.length > 3 && !GENERIC.has(w)));
    const shared = raceName(b.race!).split(/[\s-]+/).find((w) => words.has(plain(w)));
    if (!shared) continue;
    const ta = raceTime(a), tb = raceTime(b), gain = ta.t - tb.t;
    if (ta.key !== tb.key || gain < 5 || (best && gain <= best.gain)) continue;
    best = { a, b, place: cap(shared), gain };
  }
  if (!best) return null;
  const { a, b, place, gain } = best, ta = raceTime(a), tb = raceTime(b);
  const meters = ta.key ? STD.find(([k]) => k === ta.key)![1] : a.m;
  const left = Math.round((meters * (1 - tb.t / ta.t)) / 10) * 10;
  return {
    t: "rematch", title: `${place},\ndos veces`, a: { l: cap(MESES[month(a.d)]), t: clockText(ta.t) }, b: { l: cap(MESES[month(b.d)]), t: clockText(tb.t) },
    diff: `−${clockText(gain)}`, left, ratio: tb.t / ta.t,
    line: `Cuando el de ${MESES[month(b.d)]} cruzó la meta, al de ${MESES[month(a.d)]} todavía le quedaban unos ${thousands(left)} metros.`,
  };
}

// ---------- La historia ----------

export interface Facts { titulo: string; datos: string[] }

/** El título del año y los datos que puede usar el entrenador en su frase. */
export function yearFacts(acts: WAct[], year: string): Facts {
  const runs = acts.filter((a) => a.s === "running"), box = acts.filter((a) => isBox(a.s));
  const km = sum(runs.map((a) => a.m)) / 1000;
  const mk = monthly(runs), gap = comeback(mk);
  const weeks = new Set(acts.map((a) => Math.floor((dayOfYear(a.d) + 3) / 7)));
  const all = [...weeks], span = all.length ? Math.max(...all) - Math.min(...all) + 1 : 1;
  const share = weeks.size / span;
  const titulo = gap ? "Modo\nremontada"
    : box.length >= 25 && runs.length >= 25 ? "Motor\nhíbrido"
      : box.length > runs.length ? "Alma\nde box"
        : km >= 1500 ? "Devora\nkilómetros"
          : share >= 0.9 ? "Sin faltar\na la cita" : "Paso\na paso";
  const bests = yearBests(acts);
  return {
    titulo,
    datos: [
      `${acts.length} entrenos, ${Math.round(sum(acts.map((a) => a.t)) / 3600)} horas en total`,
      `${Math.round(km)} km corriendo en ${runs.length} salidas`,
      `km corriendo por mes: ${mk.map((v, i) => `${MESES[i]} ${Math.round(v)}`).slice(acts.length ? month(acts[0].d) : 0, acts.length ? month(acts.at(-1)!.d) + 1 : 12).join(", ")}`,
      `semanas con algún entreno: ${weeks.size} de ${span}`,
      box.length ? `${box.length} sesiones de hybrid/CrossFit` : "",
      ...acts.filter((a) => a.race).map((a) => { const r = raceTime(a); return `carrera: ${raceName(a.race!)}, ${dayMonth(a.d)}, ${r.km} km en ${clockText(r.t)}`; }),
      ...Object.entries(bests).map(([k, b]) => `mejor ${BEST_LABEL[k]} del año: ${clockText(b.t)} (${dayMonth(b.d)})`),
    ].filter(Boolean),
  };
}

function monthly(runs: WAct[]): number[] {
  const mk = Array(12).fill(0) as number[];
  for (const a of runs) mk[month(a.d)] += a.m / 1000;
  return mk;
}

/** ¿Hubo un parón de dos meses o más y luego volvió a correr de verdad? */
function comeback(mk: number[]): { low: number; peak: number } | null {
  const max = Math.max(...mk), first = mk.findIndex((v) => v > 0);
  if (max < 30 || first < 0) return null;
  let best: { low: number; peak: number; len: number } | null = null;
  for (let i = first + 1; i < 12; i++) {
    let j = i; while (j < 12 && mk[j] < max * 0.15) j++;
    if (j - i >= 2 && j < 12) {
      const after = mk.slice(j), peak = j + after.indexOf(Math.max(...after));
      const seg = mk.slice(i, j), low = i + seg.lastIndexOf(Math.min(...seg));
      if (mk[peak] >= max * 0.6 && mk.slice(first, i).some((v) => v >= 20) && (!best || j - i > best.len)) best = { low, peak, len: j - i };
    }
    i = Math.max(i, j - 1);
  }
  return best;
}

export function yearBests(acts: WAct[]): Record<string, { t: number; d: string }> {
  const out: Record<string, { t: number; d: string }> = {};
  for (const k of Object.keys(BEST_LABEL)) for (const a of acts) {
    const t = a.s === "running" ? a.best?.[k] : null;
    if (t && (!out[k] || t < out[k].t)) out[k] = { t, d: a.d };
  }
  return out;
}

export function buildStory(input: { name: string; year: string; acts: WAct[]; routes: WRoutes; coach: string | null }): Story {
  const { name, year, routes } = input;
  const acts = [...input.acts].sort((a, b) => a.d.localeCompare(b.d) || (a.h ?? 12) - (b.h ?? 12));
  const runs = acts.filter((a) => a.s === "running");
  const N = acts.length, first = N ? month(acts[0].d) : 0, last = N ? month(acts[N - 1].d) : 11;
  const slides: Slide[] = [];
  slides.push({ t: "cover", name, year, line: `${N} entrenos, de ${MESES[first]} a ${MESES[last]}.` });

  // Kilómetros
  const km = sum(runs.map((a) => a.m)) / 1000, runH = sum(runs.map((a) => a.t)) / 3600;
  if (km >= 50) {
    const mar = km / 42.195, whole = Math.floor(mar), frac = mar - whole;
    const n = frac >= 0.8 ? whole + 1 : whole, half = frac >= 0.35 && frac < 0.8;
    const title = `${WORDS[n] ?? n} ${n === 1 ? "maratón" : "maratones"}${half ? " y media" : ""}`;
    slides.push({ t: "km", km: thousands(km), title, line: `Cada raya son 42,2 km. En total, ${Math.round(runH)} horas en marcha.`, bars: mar });
  }

  // Subida
  const up = sum(runs.map((a) => a.e));
  if (up >= 600) {
    const peak = PEAKS.find(([, m]) => up / m <= 0.95) ?? PEAKS[PEAKS.length - 1];
    const pct = up / peak[1];
    const line = pct >= 1 ? `Es como subir el Everest ${decimal(pct)} veces desde el nivel del mar.`
      : pct >= 0.85 ? `Saliendo desde la playa, estarías a un paso de la cima del ${peak[0]}.`
        : pct >= 0.62 && pct <= 0.71 ? `Saliendo desde la playa, ya irías por dos tercios del ${peak[0]}. Queda lo peor.`
          : `Saliendo desde la playa, ya irías por el ${Math.round(pct * 100)} % del ${peak[0]}.`;
    slides.push({ t: "climb", m: thousands(up), peak: peak[0], peakM: thousands(peak[1]), pct, line });
  }

  // Meses
  const mk = monthly(runs), span = mk.slice(first, last + 1), max = Math.max(...mk), top = mk.indexOf(max);
  if (km >= 50 && span.length >= 3) {
    const gap = comeback(mk);
    const months = span.map((v, i) => ({ l: MESES[first + i][0].toUpperCase(), km: Math.round(v) }));
    let title: string, line: string, marks: number[];
    if (gap) {
      const low = Math.round(mk[gap.low]);
      title = "Hubo un parón.\nY luego volviste.";
      line = `En ${MESES[gap.low]} ${low ? `corriste ${low} km` : "no corriste ni un kilómetro"}. En ${MESES[gap.peak]}, ${Math.round(mk[gap.peak])}${gap.peak === top ? ": tu mes con más kilómetros del año" : ""}.`;
      marks = [first, gap.low, gap.peak];
    } else {
      const full = span.slice(0, Math.max(3, span.length - 1)), low = first + full.indexOf(Math.min(...full));
      const rise = span.length >= 6 && sum(full.slice(-3)) > 1.3 * sum(full.slice(0, 3));
      title = rise ? "Fuiste de\nmenos a más." : `Tu mes fue\n${MESES[top]}.`;
      line = `${cap(MESES[top])} fue tu mes con más kilómetros: ${Math.round(max)}. El más tranquilo, ${MESES[low]}, con ${Math.round(mk[low])}.`;
      marks = [low, top];
    }
    slides.push({ t: "months", title, line, months, marks: [...new Set(marks.map((x) => x - first))] });
  }

  // La ruta de siempre
  const withRoute = runs.flatMap((act) => { const p = act.id != null ? routes[act.id]?.p : null; return p && p.length > 8 ? [{ act, p }] : []; });
  const same = sameRoute(withRoute);
  if (same.length >= 5) {
    const xs = same.flatMap((r) => r.q.map((p) => p[0])), ys = same.flatMap((r) => r.q.map((p) => p[1]));
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], f = Math.min(330 / (x1 - x0 || 1), 310 / (y1 - y0 || 1));
    const ds = same.map((r) => r.act.d).sort();
    slides.push({
      t: "route", n: same.length, line: `Entre el ${dayMonth(ds[0])} y el ${dayMonth(ds.at(-1)!)} saliste ${same.length} veces por el mismo sitio. Las farolas ya te saludan.`,
      paths: same.slice(0, 40).map((r) => r.q.map(([x, y]) => [Math.round((x - (x0 + x1) / 2) * f * 10) / 10, Math.round((y - (y0 + y1) / 2) * f * 10) / 10])),
    });
  }

  // Día de la semana
  const days = Array(7).fill(0) as number[];
  for (const a of acts) days[weekdayIndex(a.d)]++;
  const topDay = days.indexOf(Math.max(...days)), lowDay = days.lastIndexOf(Math.min(...days));
  if (N >= 20) {
    const plural = (i: number) => (i < 5 ? DAY_NAMES[i] : DAY_NAMES[i] + "s");
    const low = days[lowDay];
    const tail = low === 0 ? ` En ${DAY_NAMES[lowDay]}, ninguno: ese día es sagrado.` : low <= (N / 7) * 0.45 ? ` Los ${plural(lowDay)}, solo ${low === 1 ? "uno" : (WORDS[low] ?? String(low)).toLowerCase()}: ese día es sagrado.` : "";
    slides.push({ t: "day", title: `Eres de\nlos ${plural(topDay)}`, line: `${days[topDay]} de tus ${N} entrenos cayeron en ${DAY_NAMES[topDay]}.${tail}`, days, top: topDay });
  }

  // Horas
  const timed = acts.filter((a) => a.h != null), hours = Array(24).fill(0) as number[];
  for (const a of timed) hours[a.h!]++;
  if (timed.length >= 20 && timed.length >= N * 0.7) {
    const peakH = hours.indexOf(Math.max(...hours)), late = sum(hours.slice(21)), all = timed.length === N;
    const who = all ? `${N} entrenos` : `${timed.length} entrenos con hora`;
    const siesta = hours[15] === 0 && hours[peakH] >= 5;
    const at = `las ${peakH > 12 ? peakH - 12 : peakH} de la ${peakH < 12 ? "mañana" : peakH < 21 ? "tarde" : "noche"}`.replace(/^las 1 /, "la 1 ");
    slides.push({
      t: "hours", hours, top: peakH, empty: siesta ? 15 : null,
      title: siesta ? "La siesta\nno se toca" : peakH >= 20 ? "Ave\nnocturna" : peakH <= 9 ? "Antes que\nnadie" : peakH <= 13 ? "Con el sol\nbien alto" : "De tarde,\nmejor",
      line: siesta ? `${who} y ninguno empezó a las tres de la tarde.${late >= 5 ? ` A partir de las nueve de la noche, en cambio, ${late}.` : ` Tu hora favorita, ${at}.`}`
        : `De ${who}, ${hours[peakH]} empezaron sobre ${at}.`,
    });
  }

  // Deportes
  const count = new Map<string, number>();
  for (const a of acts) count.set(a.s, (count.get(a.s) ?? 0) + 1);
  const third = [...count.entries()].filter(([s]) => s !== "running" && s !== "other" && !isBox(s)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const cls = (s: string): SportClass => (s === "running" ? "run" : isBox(s) ? "box" : s === third ? "third" : "other");
  const cells = acts.map((a) => cls(a.s)), n = (k: SportClass) => cells.filter((c) => c === k).length;
  if (N >= 20 && n("run") < N * 0.93) {
    const boxName = [count.has("hybrid") ? "hybrid" : "", count.has("crossfit") ? "CrossFit" : ""].filter(Boolean).join(" y ");
    const legend = ([["run", "corriendo"], ["box", boxName], ["third", third ? sportLabel(third).toLowerCase().split(" /")[0] : ""], ["other", "otras cosas"]] as [SportClass, string][])
      .map(([k, l]) => ({ k, n: n(k), l })).filter((x) => x.n > 0);
    slides.push({ t: "sports", title: n("box") > n("run") ? "El box\nes tu casa" : "No solo\ncorres", cells, legend });
  }

  // Latidos y pasos
  const hrActs = acts.filter((a) => a.hr), beats = sum(hrActs.map((a) => (a.hr! * a.t) / 60));
  const stepRuns = runs.filter((a) => a.steps), steps = sum(stepRuns.map((a) => a.steps!));
  if (hrActs.length >= N * 0.9 && runs.length >= 10 && stepRuns.length >= runs.length * 0.9) {
    const r = beats / steps, tie = Math.abs(r - 1) <= 0.03;
    const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2).replace(".", ",")} M` : `${Math.round(v / 1000)}.000`);
    slides.push({
      t: "beats", beats: big(beats), steps: big(steps),
      title: tie ? "Empate técnico" : r > 1 ? "Gana el corazón" : "Ganan las piernas",
      line: tie ? "Un latido por cada paso. Ni queriendo sale así." : r > 1 ? `${decimal(r)} latidos por cada paso. El motor no para ni cuando tú paras.` : `${decimal(1 / r)} pasos por cada latido. Corazón tranquilo, piernas rápidas.`,
    });
  }

  // Pizzas
  const kcalActs = acts.filter((a) => a.kcal), kcal = sum(kcalActs.map((a) => a.kcal!)), pizzas = Math.round(kcal / PIZZA_KCAL);
  if (pizzas >= 8 && kcalActs.length >= N * 0.85) {
    const weeks = N ? (dayOfYear(acts[N - 1].d) - dayOfYear(acts[0].d) + 1) / 7 : 52, per = Math.round(pizzas / weeks);
    slides.push({ t: "pizzas", n: pizzas, line: `Has quemado ${thousands(Math.round(kcal / 100) * 100)} calorías, a unas ${PIZZA_KCAL} por pizza. ${per >= 1 && per <= 6 ? `${WORDS[per]} por semana, sin remordimientos.` : "Te las has ganado."}` });
  }

  // Carreras y marcas
  const races = acts.filter((a) => a.race && a.t > 0);
  const again = rematch(races);
  if (again) slides.push(again);
  if (races.length >= 2 && (!again || races.length >= 4)) {
    slides.push({ t: "races", rows: races.slice(-6).map((a) => { const r = raceTime(a); return { n: raceName(a.race!), i: `${dayMonth(a.d)}${a.m ? ` · ${r.km} km` : ""}`, t: clockText(r.t) }; }) });
  }
  const bests = yearBests(acts), rows = Object.entries(bests).map(([k, b]) => ({ l: BEST_LABEL[k], t: clockText(b.t), d: dayMonth(b.d), raw: b.d }));
  if (rows.length >= 2) {
    const oneDay = rows.length >= 3 && new Set(rows.map((r) => r.raw)).size === 1, race = acts.find((a) => a.d === rows[0].raw && a.race);
    const cnt = (WORDS[rows.length] ?? String(rows.length)).toLowerCase();
    slides.push({
      t: "bests", kicker: oneDay ? cap(`${DAY_NAMES[weekdayIndex(rows[0].raw)]} ${Number(rows[0].raw.slice(8))} de ${MESES[month(rows[0].raw)]}`) : `Lo mejor de ${year}`,
      title: oneDay ? "Te salió\ntodo el\nmismo día" : "Tus\nmejores\nmarcas", rows: rows.map(({ raw: _r, ...r }) => (oneDay ? { ...r, d: "" } : r)),
      line: oneDay ? `Tus ${cnt} mejores marcas del año salieron ${race ? `en la misma carrera: ${raceName(race.race!)}` : "en la misma salida"}.` : "Mejor tramo dentro de cualquier salida del año.",
    });
  }

  // La animación
  const events: ReplayEvent[] = acts.map((a) => {
    const run = a.s === "running", p = run && a.id != null ? routes[a.id]?.p : null, ev: ReplayEvent = { a: dayOfYear(a.d), m: month(a.d), k: cls(a.s), km: run ? a.m / 1000 : 0, h: a.t / 3600, e: run ? a.e : 0 };
    if (p && p.length > 8) ev.p = onWheel(p, ev.a, a.m);
    if (a.race) {
      const r = raceTime(a), best = r.key && bests[r.key]?.d === a.d && races.filter((x) => raceTime(x).key === r.key).length > 1;
      ev.race = raceName(a.race); ev.info = `${dayMonth(a.d)}${a.m ? ` · ${r.km} km` : ""} · ${clockText(r.t)}${best ? " · mejor del año" : ""}`;
    }
    return ev;
  });
  if (N >= 10) slides.push({ t: "replay" });

  const facts = yearFacts(acts, year);
  slides.push({ t: "title", year, title: facts.titulo, coach: input.coach || `${N} entrenos${km >= 50 ? ` y ${thousands(km)} kilómetros` : ""}. El año que viene, a por más.` });
  slides.push({ t: "share" });

  const mark = bests["21k"] ? { v: clockText(bests["21k"].t), l: "mejor media" } : bests["10k"] ? { v: clockText(bests["10k"].t), l: "mejor 10 km" } : { v: `${Math.round(sum(acts.map((a) => a.t)) / 3600)} h`, l: "entrenando" };
  const card = { title: facts.titulo, stats: [{ v: thousands(km), l: "km corriendo" }, { v: String(N), l: "entrenos" }, mark, pizzas >= 8 ? { v: String(pizzas), l: "pizzas" } : { v: thousands(up), l: "m de subida" }] };
  return { year, name, slides, events, card };
}
