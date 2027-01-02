// Repasa una semana ANTES de guardarla, como lo haría otro entrenador: reparto, volumen, ritmos, carreras, pausas y lesiones.
// Lo que no cuadra vuelve a la IA para que lo corrija. Sin dependencias de servidor.
import { addDays, daysBetween, DAY_NAMES, weekdayIndex } from "../dates";
import { normalizeSteps, stepLength, type Step } from "../intervals-format";
import { clockText, timeFor } from "../predict";
import { isExtra, partOf } from "../race-day";
import { RUN_INSIDE, type WeekTemplate } from "../sports";
import type { SportPause } from "../strength";
import { judgeOf, sessionType } from "./judge";
import type { TrainingPaces } from "./paces";
import type { WeekTarget } from "./week-target";
import { workoutById } from "./workouts";

export interface CheckSession { date: string; slot?: string; sport: string; title: string; details?: string | null; target?: Record<string, unknown> | null }
export interface CheckRace { name: string; date: string; distance: string; priority: string; km: number | null; sport: string }
export interface WeekCheckInput {
  sessions: CheckSession[]; from: string; to: string;
  target?: WeekTarget | null; paces?: TrainingPaces | null; template?: WeekTemplate | null; pauses?: SportPause[]; races?: CheckRace[];
  /** Última vez que habló de una lesión seria que sigue abierta. */
  injury?: { zona: string; ultima: string } | null;
  /** Km de running ya hechos esa semana. */
  doneKm?: number;
  /** Lo que ya está fijo en esos días (hecho o acordado). */
  busy?: { date: string; sport: string }[];
}

const day = (d: string) => `${DAY_NAMES[weekdayIndex(d)]} ${Number(d.slice(8))}`;
const QUALITY_FAMILY = new Set(["umbral", "vo2", "especifico", "control", "hibrida"]);
const QUALITY_TYPE = new Set(["cuestas_medias", "tirada_larga_final_rapido", "fartlek", "cambios", "tempo", "intervalos_umbral"]);

/** Deportes con saltos, frenazos o carrera: con una pierna lesionada, no. */
const IMPACT = new Set(["hybrid", "crossfit", "padel", "tenis", "futbol"]);
const DAYS_STOP = 4;

/** ¿Es una sesión exigente de running? */
export function isHard(s: CheckSession): boolean {
  if (s.sport !== "running" || isExtra(s)) return false;
  if (partOf(s) === "carrera") return true;
  const type = sessionType({ tipo: s.target?.tipo, title: s.title, details: s.details, pasos: normalizeSteps(s.target?.pasos as Step[]) as never, planned: true });
  const w = workoutById(type);
  return QUALITY_TYPE.has(type) || (!!w && QUALITY_FAMILY.has(w.familia));
}

const paceRange = (o: unknown): [number, number] | null => {
  const m = String(o ?? "").match(/(\d{1,2}):(\d{2})(?:\s*[-–]\s*(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const a = +m[1] * 60 + +m[2], b = m[3] ? +m[3] * 60 + +m[4] : a;
  return [Math.max(a, b), Math.min(a, b)];
};
const size = (s: Step, pace: number): { m: number } | null => {
  const l = stepLength(s);
  if (!l) return null;
  const v = parseFloat(l);
  if (l.endsWith("km")) return { m: v * 1000 };
  if (l.endsWith("mtr")) return { m: v };
  const sec = v * (l.endsWith("h") ? 3600 : l.endsWith("m") ? 60 : 1);
  return { m: (sec / pace) * 1000 };
};

/** Kilómetros de una sesión de running: lo que suman sus pasos o, si no hay, lo que dice. */
export function sessionKm(s: CheckSession, easy = 360): number {
  const steps = normalizeSteps(s.target?.pasos as Step[]);
  const one = (x: Step) => { const p = paceRange(x.objetivo); return size(x, p ? (p[0] + p[1]) / 2 : easy)?.m ?? 0; };
  const m = steps.reduce((a, x) => a + (x.tipo === "repetir" ? (x.veces ?? 1) * (x.pasos ?? []).reduce((b, k) => b + one(k), 0) : one(x)), 0);
  const said = Number(s.target?.distancia_km), min = Number(s.target?.duracion_min);
  return m > 500 ? m / 1000 : said > 0 ? said : min > 0 ? (min * 60) / easy : 0;
}

/** Ritmos que no se sostienen: suaves demasiado rápidos o series por encima de lo que puede correr. */
export function paceProblems(s: CheckSession, p: TrainingPaces): string[] {
  if (s.sport !== "running" || partOf(s) === "carrera") return [];
  const out: string[] = [], hard = isHard(s), type = sessionType({ tipo: s.target?.tipo, title: s.title, details: s.details, planned: true }), steady = judgeOf(type).patron === "steady";
  const steps = normalizeSteps(s.target?.pasos as Step[]);
  const look = (x: Step, n: number) => {
    const r = paceRange(x.objetivo);
    if (!r) return;
    const [slow, fast] = r, soft = ["calentamiento", "enfriamiento", "recuperacion", "descanso"].includes(x.tipo ?? "") || (x.tipo === "rodaje" && (steady || !hard));
    if (soft) { if (fast < p.suave[1] - 15) out.push(`${day(s.date)}, «${s.title}»: ${x.tipo} a ${clockText(fast)}/km es demasiado rápido para ser suave (su ritmo suave es ${clockText(p.suave[0])}-${clockText(p.suave[1])})`); return; }
    const m = size(x, (slow + fast) / 2)?.m ?? 0;
    if (m < 300) return; // rectas y cuestas: a sensaciones
    // Lo más rápido que puede correr el total de esa distancia fuerte, con margen por las pausas
    const limit = timeFor(Math.max(1500, m * Math.min(n, 4) * 0.55), p.vdot) / (Math.max(1500, m * Math.min(n, 4) * 0.55) / 1000);
    if (fast < limit - 6) out.push(`${day(s.date)}, «${s.title}»: ${n > 1 ? `${n} × ` : ""}${Math.round(m)} m a ${clockText(fast)}/km está por encima de lo que puede (como mucho, ${clockText(limit)}/km)`);
    else if (slow > p.suave[0] + 20 && hard && x.tipo === "carrera") out.push(`${day(s.date)}, «${s.title}»: la parte fuerte a ${clockText(slow)}/km es más lenta que su rodaje`);
  };
  for (const x of steps) { if (x.tipo === "repetir") for (const k of x.pasos ?? []) look(k, x.veces ?? 1); else look(x, 1); }
  return [...new Set(out)].slice(0, 3);
}

/** Cuántas sesiones de calidad de running caben (sin contar las carreras). */
function hardLimit(o: Omit<WeekCheckInput, "sessions">, runs: number): number {
  const tpl = (o.template?.days ?? []).filter((x) => x.some((t) => t.sport === "running")).length, k = o.target?.kind;
  return Math.max(0, (Math.max(tpl, runs) <= 2 || k === "descarga" || k === "recuperacion" || k === "retomar" && runs <= 3 ? 1 : 2) - (o.races ?? []).filter((r) => r.date >= o.from && r.date <= o.to).length);
}

/** Lo que no cuadra de la semana. Lista vacía: bien. */
export function checkWeek(o: WeekCheckInput): string[] {
  const out: string[] = [], real = o.sessions.filter((s) => s.sport !== "descanso"), runs = real.filter((s) => s.sport === "running" && !isExtra(s));
  const races = (o.races ?? []).filter((r) => r.date >= o.from && r.date <= addDays(o.to, 3));
  const dates: string[] = []; for (let d = o.from; d <= o.to; d = addDays(d, 1)) dates.push(d);
  const on = (d: string) => real.filter((s) => s.date === d);
  const raceOn = (d: string) => races.find((r) => r.date === d);

  for (const s of real) if (s.date < o.from || s.date > o.to) out.push(`«${s.title}» cae el ${s.date}, fuera de los días que hay que planificar (${o.from} a ${o.to})`);
  for (const d of dates) {
    const r = runs.filter((s) => s.date === d), tpl = o.template?.days[weekdayIndex(d)] ?? [];
    if (r.length > 1 && !raceOn(d)) out.push(`${day(d)}: hay ${r.length} sesiones de running el mismo día`);
    const gym = on(d).find((s) => RUN_INSIDE.has(s.sport));
    if (r.length && gym && !raceOn(d) && !(tpl.some((t) => t.sport === "running") && tpl.some((t) => RUN_INSIDE.has(t.sport)))) out.push(`${day(d)}: running y ${gym.sport} el mismo día`);
    if (on(d).filter((s) => s.sport === "fuerza").length > 1) out.push(`${day(d)}: dos sesiones de fuerza el mismo día`);
  }
  for (const p of o.pauses ?? []) for (const s of real) if (s.sport === p.sport && s.date >= p.desde && s.date <= p.hasta) out.push(`${day(s.date)}: ${s.sport} está en pausa del ${p.desde} al ${p.hasta} y no se puede poner`);

  // Carreras: están, y se llega y se sale de ellas con cabeza
  for (const r of races) {
    if (r.date <= o.to && !on(r.date).some((s) => s.sport === r.sport && !isExtra(s))) out.push(`${day(r.date)}: falta la carrera «${r.name}»`);
    const before = r.priority === "C" ? 1 : 3;
    for (const s of runs) { const n = daysBetween(s.date, r.date); if (n > 0 && n <= before && isHard(s) && !/activaci/i.test(`${s.title} ${s.target?.tipo ?? ""}`)) out.push(`${day(s.date)}: «${s.title}» es exigente y faltan ${n} ${n === 1 ? "día" : "días"} para «${r.name}» (prioridad ${r.priority})`); }
  }
  for (const r of o.races ?? []) { const rest = r.priority === "C" ? 1 : (r.km ?? 10) > 30 ? 10 : (r.km ?? 10) > 15 ? 5 : 3; for (const s of runs) { const n = daysBetween(r.date, s.date); if (n > 0 && n <= rest && isHard(s)) out.push(`${day(s.date)}: «${s.title}» es exigente y corrió «${r.name}» hace ${n} ${n === 1 ? "día" : "días"}`); } }

  // Calidad
  const hard = [...new Set(runs.filter((s) => isHard(s) && !raceOn(s.date)).map((s) => s.date))].sort(), tplRuns = (o.template?.days ?? []).filter((x) => x.some((t) => t.sport === "running")).length;
  const maxHard = hardLimit(o, runs.length);
  if (o.target?.kind === "arranque" && hard.length) out.push("todavía no tiene base para sesiones de calidad: cámbialas por rodajes cortos");
  else if (hard.length > maxHard) out.push(`hay ${hard.length} sesiones de calidad de running (${hard.map(day).join(", ")}) y esta semana caben ${maxHard}`);
  for (let i = 1; i < hard.length; i++) if (daysBetween(hard[i - 1], hard[i]) === 1) out.push(`${day(hard[i - 1])} y ${day(hard[i])}: calidad de running dos días seguidos`);

  // Volumen
  const t = o.target, plan = runs.filter((s) => !raceOn(s.date)), km = plan.reduce((a, s) => a + sessionKm(s), 0) + (o.doneKm ?? 0), whole = daysBetween(o.from, o.to) >= 6;
  if (t?.max != null && km > t.max * 1.12 + 1) out.push(`suma unos ${Math.round(km)} km de running y el tope de esta semana son ${t.max}`);
  if (whole && t?.min != null && km < t.min * 0.8 - 1 && tplRuns > 0) out.push(`suma unos ${Math.round(km)} km de running y debería llegar al menos a ${t.min}`);
  if (t?.long != null) for (const s of plan) { const k = sessionKm(s); if (k > t.long * 1.1 + 0.5) out.push(`${day(s.date)}: «${s.title}» sale de unos ${Math.round(k)} km y lo más largo que debería hacer son ${String(t.long).replace(".", ",")}`); }

  // Sus días
  if (whole && o.template && tplRuns && !o.injury) {
    const paused = (o.pauses ?? []).some((p) => p.sport === "running" && p.desde <= o.to && p.hasta >= o.from);
    const want = dates.filter((d) => o.template!.days[weekdayIndex(d)].some((x) => x.sport === "running")), got = [...new Set(runs.map((s) => s.date))];
    const easier = races.length > 0 || t?.kind === "recuperacion" || t?.kind === "descarga" || t?.kind === "carrera";
    if (!paused && got.length < want.length - (easier ? 1 : 0)) out.push(`su semana tipo tiene ${want.length} días de running (${want.map(day).join(", ")}) y hay ${got.length}`);
    if (got.length > want.length + (races.length ? 1 : 0)) out.push(`hay ${got.length} días de running y su semana tipo tiene ${want.length}`);
    const moved = got.filter((d) => !want.includes(d) && !raceOn(d)), free = want.filter((d) => !got.includes(d));
    if (!paused && moved.length && free.length) out.push(`${moved.map(day).join(", ")}: running fuera de sus días (los suyos son ${want.map(day).join(", ")})`);
  }

  // Lesión seria: ni impacto en los primeros días ni calidad hasta que diga que está bien
  if (o.injury) for (const s of real) if (IMPACT.has(s.sport) && daysBetween(o.injury.ultima, s.date) < DAYS_STOP) out.push(`${day(s.date)}: ${s.sport} a los ${daysBetween(o.injury.ultima, s.date)} días de contar la lesión (${o.injury.zona}): quítalo o cámbialo por algo sin impacto`);
  if (o.injury) for (const s of runs) {
    if (isHard(s)) out.push(`${day(s.date)}: «${s.title}» es exigente y tiene una lesión abierta (${o.injury.zona})`);
    else if (daysBetween(o.injury.ultima, s.date) < DAYS_STOP) out.push(`${day(s.date)}: correr a los ${daysBetween(o.injury.ultima, s.date)} días de contar la lesión (${o.injury.zona}) es pronto: espera a que diga que puede`);
    else if (sessionKm(s) > 6) out.push(`${day(s.date)}: «${s.title}» es demasiado larga para volver de una lesión (${o.injury.zona}): prueba corta de 15-25 min`);
  }
  if (o.paces) for (const s of runs) out.push(...paceProblems(s, o.paces));
  return [...new Set(out)];
}

// ---------- Arreglos seguros, por si la segunda pasada de la IA tampoco lo deja bien ----------

const easyText = (p: TrainingPaces) => `${clockText(Math.round(p.suave[0] / 5) * 5)}-${clockText(Math.round(p.suave[1] / 5) * 5)}/km`;

/** La misma sesión convertida en un rodaje suave. */
function soften<T extends CheckSession>(s: T, km: number, paces: TrainingPaces | null | undefined): T {
  const d = Math.max(3, Math.round(km * 2) / 2), txt = String(d).replace(".", ","), pace = paces ? easyText(paces) : "cómodo, a ritmo de conversación", old = (s.target ?? {}) as Record<string, unknown>;
  return { ...s, title: `Rodaje suave ${txt} km`, details: `${txt} km continuos, ${paces ? `a ${pace}` : pace}.`, why: "Sumar volumen sin fatiga y llegar bien a lo que viene.", target: { tipo: "rodaje", distancia_km: d, duracion_min: null, ritmo: pace, zona: "Z2", ...(old.zapatilla ? { zapatilla: old.zapatilla } : {}), pasos: [{ tipo: "rodaje", distancia: `${d} km`, duracion: null, objetivo: paces ? pace : "suave" }] } } as T;
}

/** Corrige lo que no admite discusión. Devuelve las sesiones y qué ha tocado. */
export function fixWeek<T extends CheckSession>(list: T[], o: Omit<WeekCheckInput, "sessions">, makeRace: (r: CheckRace) => T): { sessions: T[]; fixed: string[] } {
  const fixed: string[] = [], note = (s: string) => fixed.push(s);
  let out = list.filter((s) => s.date >= o.from && s.date <= o.to);
  if (out.length < list.length) note("sesiones fuera de la semana");
  const races = (o.races ?? []).filter((r) => r.date >= o.from && r.date <= o.to), raceOn = (d: string) => races.some((r) => r.date === d);
  out = out.filter((s) => { const paused = (o.pauses ?? []).some((p) => p.sport === s.sport && s.date >= p.desde && s.date <= p.hasta); if (paused) note(`${s.sport} en pausa`); return !paused; });
  for (const r of races) if (!out.some((s) => s.date === r.date && s.sport === r.sport && !isExtra(s))) { out.push(makeRace(r)); note(`añadida la carrera ${r.name}`); }
  // Un running y una fuerza por día: se queda la sesión más completa
  for (const d of new Set(out.map((s) => s.date))) {
    for (const sport of ["running", "fuerza"]) {
      const same = out.filter((s) => s.date === d && s.sport === sport && !isExtra(s));
      if (same.length < 2 || (sport === "running" && raceOn(d))) continue;
      const keep = [...same].sort((a, b) => Number(isHard(b)) - Number(isHard(a)) || sessionKm(b) - sessionKm(a))[0];
      out = out.filter((s) => !same.includes(s) || s === keep); note(`dos sesiones de ${sport} el ${d}`);
    }
  }
  const runs = () => out.filter((s) => s.sport === "running" && !isExtra(s) && !raceOn(s.date)).sort((a, b) => a.date.localeCompare(b.date));
  const replace = (s: T, n: T) => { out = out.map((x) => (x === s ? n : x)); };
  if (o.injury) { const i = o.injury, n = out.length; out = out.filter((s) => !(IMPACT.has(s.sport) && daysBetween(i.ultima, s.date) < DAYS_STOP)); if (out.length < n) note("sin impacto los primeros días de la lesión"); }
  if (o.injury) for (const s of runs()) {
    if (daysBetween(o.injury.ultima, s.date) < DAYS_STOP) { out = out.filter((x) => x !== s); note(`sin correr el ${s.date} por la lesión`); }
    else if (isHard(s) || sessionKm(s) > 6) { replace(s, soften(s, 3, o.paces)); note(`${s.date} suave por la lesión`); }
  }
  // Calidad pegada a una carrera o dos días seguidos
  const near = (s: T) => (o.races ?? []).some((r) => { const n = daysBetween(s.date, r.date), back = r.priority === "C" ? 1 : (r.km ?? 10) > 30 ? 10 : (r.km ?? 10) > 15 ? 5 : 3; return (n > 0 && n <= (r.priority === "C" ? 1 : 3)) || (n < 0 && -n <= back); });
  let prev = "";
  for (const s of runs()) {
    if (!isHard(s) || /activaci/i.test(`${s.title} ${s.target?.tipo ?? ""}`)) continue;
    if (near(s) || (prev && daysBetween(prev, s.date) === 1)) { replace(s, soften(s, Math.min(8, sessionKm(s) * 0.8), o.paces)); note(`${s.date}: la calidad pasa a rodaje suave`); } else prev = s.date;
  }
  // Más calidad de la que cabe: se queda la primera (o las dos primeras)
  { const hards = runs().filter((s) => isHard(s) && !/activaci/i.test(`${s.title} ${s.target?.tipo ?? ""}`)), cap = o.target?.kind === "arranque" ? 0 : hardLimit(o, runs().length); for (const s of hards.slice(cap)) { replace(s, soften(s, Math.min(8, sessionKm(s) * 0.8), o.paces)); note(`${s.date}: sobraba calidad, pasa a rodaje suave`); } }
  // Una sesión de series más larga que lo más largo que debería correr: menos repeticiones
  if (o.target?.long != null) for (const s of runs()) {
    const long = o.target.long * 1.1 + 0.5, steps = normalizeSteps(s.target?.pasos as Step[]), reps = steps.filter((x) => x.tipo === "repetir");
    if (!isHard(s) || sessionKm(s) <= long || reps.length !== 1) continue;
    const was = reps[0].veces ?? 1, at = (v: number) => ({ ...s, target: { ...s.target, distancia_km: null, duracion_min: null, pasos: steps.map((x) => (x === reps[0] ? { ...x, veces: v } : x)) } });
    let v = was; while (v > 2 && sessionKm(at(v)) > long) v--;
    if (sessionKm(at(v)) > long) { replace(s, soften(s, Math.min(8, o.target.long), o.paces)); note(`${s.date}: series demasiado largas, pasa a rodaje`); continue; }
    const swap = (t: string | null | undefined) => (t ? t.replace(new RegExp(`\\b${was}(\\s*[x×])`, "g"), `${v}$1`) : t ?? null);
    replace(s, { ...at(v), title: swap(s.title) ?? s.title, details: swap(s.details) }); note(`${s.date}: de ${was} a ${v} repeticiones`);
  }
  // Running el día del hybrid sin ser su costumbre: a un día suyo que esté libre o fuera
  const taken = (d: string) => (o.busy ?? []).some((b) => b.date === d && (b.sport === "running" || RUN_INSIDE.has(b.sport)));
  const tplOf = (d: string) => o.template?.days[weekdayIndex(d)] ?? [];
  for (const s of runs()) {
    const t = tplOf(s.date), gym = out.some((x) => x.date === s.date && RUN_INSIDE.has(x.sport));
    if (!gym || (t.some((x) => x.sport === "running") && t.some((x) => RUN_INSIDE.has(x.sport)))) continue;
    let free = ""; for (let d = o.from; d <= o.to; d = addDays(d, 1)) if (!free && tplOf(d).some((x) => x.sport === "running") && !raceOn(d) && !runs().some((x) => x.date === d) && !out.some((x) => x.date === d && RUN_INSIDE.has(x.sport)) && !taken(d) && !isHard(s)) free = d;
    if (free) { replace(s, { ...s, date: free }); note(`el running del ${s.date} pasa al ${free}`); } else { out = out.filter((x) => x !== s); note(`running el mismo día que el box (${s.date})`); }
  }
  // Un rodaje en un día que no es suyo, teniendo libre uno que sí
  for (const s of runs()) {
    if (isHard(s) || tplOf(s.date).some((x) => x.sport === "running")) continue;
    for (let d = o.from; d <= o.to; d = addDays(d, 1)) if (tplOf(d).some((x) => x.sport === "running") && !raceOn(d) && !runs().some((x) => x.date === d) && !out.some((x) => x.date === d && RUN_INSIDE.has(x.sport)) && !taken(d) && !(o.injury && daysBetween(o.injury.ultima, d) < DAYS_STOP)) { replace(s, { ...s, date: d }); note(`el rodaje del ${s.date} pasa al ${d}, que es su día`); break; }
  }
  // Más días de running de los suyos: sobran los suaves más cortos en días que no son suyos
  const want = [0, 1, 2, 3, 4, 5, 6].filter((i) => o.template?.days[i]?.some((x) => x.sport === "running")).length;
  if (want) for (const s of runs().filter((x) => !tplOf(x.date).some((t) => t.sport === "running") && !isHard(x)).sort((a, b) => sessionKm(a) - sessionKm(b))) if (new Set(runs().map((x) => x.date)).size > want) { out = out.filter((x) => x !== s); note(`running de más el ${s.date}`); }
  // Tirada larga y total dentro de lo que toca
  if (o.target?.long != null) for (const s of runs()) if (!isHard(s) && sessionKm(s) > o.target.long * 1.1 + 0.5) { const long = soften(s, o.target.long, o.paces), k = Number(long.target?.distancia_km); replace(s, { ...long, title: `Tirada larga ${String(k).replace(".", ",")} km`, why: "Resistencia, creciendo poco a poco.", target: { ...long.target, tipo: "tirada_larga" } }); note(`tirada larga a ${k} km`); }
  if (o.target?.max != null) {
    const sum = () => runs().reduce((a, s) => a + sessionKm(s), 0) + (o.doneKm ?? 0), over = sum() - o.target.max;
    const soft = runs().filter((s) => !isHard(s) && normalizeSteps(s.target?.pasos as Step[]).length <= 1), kms = soft.reduce((a, s) => a + sessionKm(s), 0);
    if (over > o.target.max * 0.12 + 1 && kms > 0) { const f = Math.max(0.55, 1 - over / kms), long = [...soft].sort((a, b) => sessionKm(b) - sessionKm(a))[0]; for (const s of soft) { const n = soften(s, sessionKm(s) * f, o.paces), k = Number(n.target?.distancia_km); replace(s, s === long && k > 8 ? { ...n, title: `Tirada larga ${String(k).replace(".", ",")} km`, target: { ...n.target, tipo: "tirada_larga" } } : n); } note(`volumen ajustado a unos ${Math.round(sum())} km`); }
  }
  // Series más rápidas de lo que puede: al ritmo que sí
  if (o.paces) for (const s of runs()) if (isHard(s) && paceProblems(s, o.paces).some((x) => /por encima/.test(x))) {
    const p = o.paces; let text = `${s.details ?? ""}`, title = s.title;
    const fix = (x: Step, n: number): Step => {
      const g = paceRange(x.objetivo); if (!g || ["calentamiento", "enfriamiento", "recuperacion", "descanso"].includes(x.tipo ?? "")) return x;
      const m = size(x, (g[0] + g[1]) / 2)?.m ?? 0; if (m < 300) return x;
      const d = Math.max(1500, m * Math.min(n, 4) * 0.55), limit = timeFor(d, p.vdot) / (d / 1000); if (g[1] >= limit - 6) return x;
      const good = `${clockText(Math.ceil((limit + 8) / 5) * 5)}-${clockText(Math.ceil(limit / 5) * 5)}`, old = String(x.objetivo).match(/\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?/)![0];
      text = text.split(old).join(good); title = title.split(old).join(good);
      return { ...x, objetivo: String(x.objetivo).replace(old, good) };
    };
    const pasos = normalizeSteps(s.target?.pasos as Step[]).map((x) => (x.tipo === "repetir" ? { ...x, pasos: x.pasos?.map((k) => fix(k, x.veces ?? 1)) } : fix(x, 1)));
    replace(s, { ...s, title, details: text || null, target: { ...s.target, pasos, ritmo: null } }); note(`${s.date}: ritmo de las series corregido`);
  }
  // Ritmo suave demasiado rápido: se pone el suyo
  if (o.paces) for (const s of runs()) if (!isHard(s) && paceProblems(s, o.paces).length && normalizeSteps(s.target?.pasos as Step[]).length === 1) { replace(s, soften(s, sessionKm(s), o.paces)); note(`${s.date}: ritmo suave corregido`); }
  // Un día con entreno no es de descanso
  out = out.filter((s) => s.sport !== "descanso" || !out.some((x) => x.date === s.date && x.sport !== "descanso"));
  return { sessions: out, fixed };
}
