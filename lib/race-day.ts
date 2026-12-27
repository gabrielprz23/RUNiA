// El día de una carrera, el calentamiento y el enfriamiento son actividades APARTE: la carrera se corre libre,
// con su propio registro (y su propio tiempo). Aquí se separan si el entrenador lo mete todo en una sesión,
// se ordenan y se decide a cuál corresponde cada actividad que llega. Sin dependencias de servidor.
import { raceMeters } from "./predict";
import { fmtDistance, normalizeSteps, type Step } from "./intervals-format";

export type Part = "calentamiento" | "carrera" | "enfriamiento";
type Target = Record<string, unknown> | null | undefined;
export interface RaceSession { date: string; slot?: string; sport: string; title: string; details?: string | null; why?: string | null; target?: Target }
export interface RaceDayEvent { name: string; date: string; distance: string; priority?: string | null; goal?: string | null }

/**
 * ¿La carrera va al reloj como entreno, con su ritmo? Solo si la corre como entreno: una C, salvo que busque marca
 * o vaya a disfrutar; una B, solo si su objetivo lo dice. En una A va a lo que dé: siempre libre.
 */
export function raceOnWatch(ev: RaceDayEvent): boolean {
  const goal = plain(ev.goal);
  if (ev.priority === "A") return false;
  if (/entren|controlad|\btest\b|\bseries\b|sin vaciar/.test(goal)) return true;
  return ev.priority === "C" && !/tope|maxim|marca|mejor tiempo|record|\bmmp\b|\bpb\b|bajar|\bsub\b|\bsub ?-?\d|menos de|debajo de|\d:\d\d|darlo todo|a muerte|disfrut|a sensaciones|libre/.test(goal);
}
const ruleOf = (ev: RaceDayEvent) => `${ev.priority ?? "?"}${ev.goal ? ` · ${ev.goal}` : ""}`;

const ORDER: Record<Part, number> = { calentamiento: 0, carrera: 1, enfriamiento: 2 };
export const partOf = (p: { target?: Target } | null | undefined): Part | null => { const x = p?.target?.parte; return typeof x === "string" && x in ORDER ? (x as Part) : null; };
/** Calentamiento o enfriamiento de una carrera: acompaña, no es "el entreno del día". */
export const isExtra = (p: { target?: Target }) => { const x = partOf(p); return x === "calentamiento" || x === "enfriamiento"; };
/** Orden dentro del mismo hueco del día: calentar, correr, soltar. */
export const partOrder = (p: { target?: Target }) => { const x = partOf(p); return x ? ORDER[x] : 1; };

const plain = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const meters = (d?: string | null) => { const f = d ? fmtDistance(d) : null; return f ? parseFloat(f) * (f.endsWith("km") ? 1000 : 1) : null; };
const kind = (s: Step) => plain(s.tipo);
const GENERIC = new Set(["carrera", "popular", "media", "maraton", "trail", "cross", "nocturna", "solidaria", "ciudad"]);
const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !GENERIC.has(w));

function titlePart(title: string): Part | null {
  const t = plain(title).trim();
  if (/^(calentamiento|activacion)\b/.test(t)) return "calentamiento";
  if (/^(enfriamiento|vuelta a la calma|soltar)\b/.test(t)) return "enfriamiento";
  return null;
}

/** ¿Es la sesión de la carrera (y no otro trote de ese día)? */
function isTheRace(s: RaceSession, ev: RaceDayEvent): boolean {
  if (partOf(s) === "carrera") return true;
  if (isExtra(s) || titlePart(s.title)) return false;
  const name = words(ev.name), title = plain(s.title);
  if (name.length && name.some((w) => title.includes(w))) return true;
  const m = raceMeters(ev.distance, ev.name);
  if (!m) return false;
  return normalizeSteps(s.target?.pasos as Step[]).some((x) => { const d = meters(x.distancia); return d != null && Math.abs(d - m) <= m * 0.2; }) || Number(s.target?.distancia_km) * 1000 >= m * 0.8;
}

/** Los trozos de la descripción: "Calentamiento: … Parte principal: … Vuelta a la calma: …". */
function splitDetails(text: string | null | undefined): Record<Part, string | null> | null {
  const t = String(text ?? ""), re = /(calentamiento|parte principal|carrera|vuelta a la calma|enfriamiento)\s*:\s*/gi, marks = [...t.matchAll(re)];
  if (!marks.length) return null;
  const out: Record<Part, string | null> = { calentamiento: null, carrera: t.slice(0, marks[0].index).trim() || null, enfriamiento: null };
  marks.forEach((m, i) => {
    const k = plain(m[1]), part: Part = k === "calentamiento" ? "calentamiento" : /calma|enfria/.test(k) ? "enfriamiento" : "carrera";
    const body = t.slice(m.index + m[0].length, marks[i + 1]?.index ?? t.length).trim().replace(/[;,·+\-–]+$/, "").trim();
    if (body) out[part] = [out[part], body[0].toUpperCase() + body.slice(1)].filter(Boolean).join(" ");
  });
  return out;
}

/** Separa la sesión de la carrera en calentamiento, carrera y enfriamiento. La carrera va siempre; los otros, si los hay. */
function splitOne(s: RaceSession, ev: RaceDayEvent): { before: RaceSession | null; race: RaceSession; after: RaceSession | null } {
  const { tipo: _t, parte: _p, duracion_min, regla, ...rest } = (s.target ?? {}) as Record<string, unknown>;
  const steps = normalizeSteps(rest.pasos as Step[]), m = raceMeters(ev.distance, ev.name);
  const free = (x: Step) => kind(x) !== "repetir" && !["calentamiento", "enfriamiento", "recuperacion", "descanso"].includes(kind(x));
  // Dónde empieza y acaba la carrera dentro de los pasos
  let from = m ? steps.findIndex((x) => { const d = free(x) ? meters(x.distancia) : null; return d != null && Math.abs(d - m) <= m * 0.2; }) : -1;
  if (from < 0) { let last = -1; steps.forEach((x, i) => { if (["calentamiento", "repetir", "recuperacion", "descanso"].includes(kind(x)) && steps.slice(i + 1).some(free)) last = i; }); from = steps.findIndex((x, i) => i > last && free(x)); }
  let to = from;
  while (from >= 0 && to + 1 < steps.length && free(steps[to + 1]) && kind(steps[to + 1]) === "carrera") to++;
  const pre = from > 0 ? steps.slice(0, from) : from < 0 ? steps.filter((x) => kind(x) !== "enfriamiento") : [], post = from >= 0 ? steps.slice(to + 1) : steps.filter((x) => kind(x) === "enfriamiento");
  const mixed = pre.length > 0 || post.length > 0, txt = mixed ? splitDetails(s.details) : null;
  const own = from >= 0 ? steps.slice(from, to + 1) : [];
  const shoe = rest.zapatilla ? { zapatilla: rest.zapatilla } : {};
  const extra = (parte: Part, title: string, pasos: Step[]): RaceSession | null => (pasos.length ? { date: s.date, slot: s.slot, sport: "running", title, details: txt?.[parte] ?? null, why: null, target: { parte, ...shoe, pasos } } : null);
  const pace = (o: unknown) => /\d:\d\d/.test(String(o ?? ""));
  const ritmo = own.length === 1 && pace(own[0].objetivo) ? own[0].objetivo : mixed && !pace(rest.ritmo) ? null : (rest.ritmo as string | null | undefined) ?? null;
  const dist = m ? m / 1000 : own.length === 1 && meters(own[0].distancia) ? meters(own[0].distancia)! / 1000 : Number(rest.distancia_km) || null;
  // Libre o con su ritmo en el reloj: se decide una vez por prioridad y objetivo, y de nuevo si cambian. Lo que pida él después se respeta.
  const rule = ruleOf(ev), decide = mixed || regla !== rule;
  const paced = own.length && own.every((x) => pace(x.objetivo) && (x.distancia || x.duracion)) ? own : ritmo && pace(ritmo) && dist ? [{ tipo: "carrera", duracion: null, distancia: `${String(Math.round(dist * 10) / 10).replace(".", ",")} km`, objetivo: ritmo }] : [];
  const pasos = decide ? (raceOnWatch(ev) ? paced : []) : steps;
  return {
    before: extra("calentamiento", "Calentamiento", pre),
    after: extra("enfriamiento", "Enfriamiento", post),
    race: {
      ...s, details: txt ? txt.carrera : s.details ?? null,
      target: { ...rest, parte: "carrera", regla: rule, ...(dist ? { distancia_km: dist } : {}), ...(ritmo ? { ritmo } : {}), ...(!mixed && duracion_min != null ? { duracion_min } : {}), pasos },
    },
  };
}

const hybrid = (e: RaceDayEvent) => /hyrox|deka|h[ií]brid/i.test(`${e.distance} ${e.name}`);

/**
 * Deja los días de carrera con sus partes separadas. Devuelve las sesiones de esos días que cambian:
 * `index` es la posición de la original (null = sesión nueva).
 */
export function raceDayChanges(list: RaceSession[], events: RaceDayEvent[]): { index: number | null; session: RaceSession }[] {
  const out: { index: number | null; session: RaceSession }[] = [];
  for (const ev of events) {
    if (hybrid(ev)) continue;
    const day = list.map((s, index) => ({ s, index })).filter((x) => x.s.date === ev.date && x.s.sport === "running");
    const race = day.find((x) => isTheRace(x.s, ev));
    if (!race) continue;
    const has: Partial<Record<Part, number>> = {};
    for (const x of day) {
      if (x === race) continue;
      const p = partOf(x.s) ?? titlePart(x.s.title);
      if (p !== "calentamiento" && p !== "enfriamiento") continue;
      has[p] = x.index;
      if (!partOf(x.s)) { const { tipo: _t, ...t } = (x.s.target ?? {}) as Record<string, unknown>; out.push({ index: x.index, session: { ...x.s, target: { ...t, parte: p } } }); }
    }
    const r = splitOne(race.s, ev);
    if (JSON.stringify(sorted(r.race)) !== JSON.stringify(sorted(race.s))) out.push({ index: race.index, session: r.race });
    for (const x of [r.before, r.after]) if (x) {
      const at = has[partOf(x)!];
      if (at == null) out.push({ index: null, session: x });
      else { const i = out.findIndex((o) => o.index === at), y = { index: at, session: { ...x, slot: list[at].slot } }; if (i >= 0) out[i] = y; else out.push(y); }
    }
  }
  return out;
}
const sorted = (s: RaceSession) => { const t = (s.target ?? {}) as Record<string, unknown>; return [s.title, s.details ?? null, Object.keys(t).sort().map((k) => [k, k === "pasos" ? normalizeSteps(t[k] as Step[]) : t[k]])]; };

/** Lo mismo sobre una lista entera (la semana que acaba de escribir el entrenador). */
export function separateRaceDays<T extends RaceSession>(list: T[], events: RaceDayEvent[]): T[] {
  const out = [...list];
  for (const c of raceDayChanges(list, events)) if (c.index != null) out[c.index] = { ...out[c.index], ...c.session }; else out.push(c.session as T);
  return out;
}

/**
 * El día de la carrera llegan varias actividades: cuál es cada una. Por distancia se reconoce la carrera;
 * lo corto es calentamiento si empezó antes y enfriamiento si empezó después.
 */
export function pickPart<P extends { target?: Target; activity_id?: number | null }>(plans: P[], act: { distance_m: number | null; start: string }, raceStart: string | null): P | null {
  const race = plans.find((p) => partOf(p) === "carrera"), open = (x: Part) => plans.find((p) => partOf(p) === x && !p.activity_id) ?? null;
  const m = Number(race?.target?.distancia_km) * 1000 || 4500;
  if ((act.distance_m ?? 0) >= m * 0.7) return open("carrera");
  return raceStart && act.start > raceStart ? open("enfriamiento") : open("calentamiento");
}

/** Para las pantallas: el día de carrera es UNA sesión (la carrera) con su calentamiento y su enfriamiento dentro. */
export function foldRaceDay<P extends { target?: Target; status?: string }>(plans: P[]): { plan: P; before: P | null; after: P | null }[] {
  const race = plans.find((p) => partOf(p) === "carrera"), part = (x: Part) => plans.find((p) => partOf(p) === x && p.status !== "skipped") ?? null;
  return plans.filter((p) => !race || !isExtra(p)).map((plan) => ({ plan, before: plan === race ? part("calentamiento") : null, after: plan === race ? part("enfriamiento") : null }));
}
