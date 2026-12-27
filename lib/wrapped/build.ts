import "server-only";
import { db, kvGet, kvSet } from "../db";
import { garmin, garminGet, garminGetBytes } from "../garmin";
import { fitBytesFromDownload, parseFit, type Streams } from "../fit";
import { icuActivities, icuFit, usingIntervals } from "../intervals-source";
import { classifySport, startIso, typeKeyOf } from "../activity-map";
import { getCustomSports, getEvents, getSportOverrides, getWeekTemplate } from "../kvdata";
import { localDate, localHour } from "../dates";
import { BEST_DISTANCES, bestEffort, historyRouteKey, historySport, type ImportedHistory } from "../stats";
import { RACE_NAME } from "../race-estimate";
import { raceMeters } from "../predict";
import { ensureCoachLine } from "./coach";
import type { LatLon, WAct, WRoutes, WState } from "./types";
import type { Split } from "../types";

const VERSION = 4;
const MIN_ACTS = 25;
const PARALLEL = 2;
const RETRY_MS = 40 * 60_000;
const LOCK_MS = 4 * 60_000;
const stateKey = (y: string) => `wrapped:${y}`;
const routesKey = (y: string) => `wrapped_routes:${y}`;
const readyKey = (y: string) => `wrapped_ready:${y}`;
const lockKey = (y: string) => `wrapped_lock:${y}`;

type Obj = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Temporada del resumen: del 15 de diciembre al 10 de enero. Fuera de ahí, null. */
export function wrappedSeason(today = localDate()): string | null {
  const y = today.slice(0, 4), md = today.slice(5);
  return md >= "12-15" ? y : md <= "01-10" ? String(Number(y) - 1) : null;
}

/** Apps donde el resumen se prepara pero todavía no se enseña. Con /tu-ano?ver=1 se puede revisar. */
const HIDDEN: string[] = [];
export const wrappedHidden = () => HIDDEN.includes(process.env.VERCEL_PROJECT_PRODUCTION_URL || "");

/** Años con el resumen ya preparado, de más nuevo a más antiguo. */
export async function wrappedYears(today = localDate()): Promise<string[]> {
  if (wrappedHidden()) return [];
  const y = Number(today.slice(0, 4)), years = [String(y), String(y - 1)];
  const { data } = await db().from("kv").select("key").in("key", years.map(readyKey));
  const have = new Set(((data || []) as { key: string }[]).map((r) => r.key));
  return years.filter((x) => have.has(readyKey(x)));
}

export const wrappedState = async (year: string) => { const s = await kvGet<WState>(stateKey(year)).catch(() => null); return s?.v === VERSION ? s : null; };
export const wrappedRoutes = async (year: string) => (await kvGet<WRoutes>(routesKey(year)).catch(() => null)) ?? {};

/** ¿Hay actividades de sobra para contar un año? */
export async function enoughForWrapped(year: string, state: WState | null): Promise<boolean> {
  if (state) return state.acts.length >= MIN_ACTS;
  const { count } = await db().from("activities").select("id", { count: "exact", head: true }).gte("local_date", `${year}-01-01`).lte("local_date", `${year}-12-31`);
  return (count ?? 0) >= MIN_ACTS;
}

type AppRow = { id: number; sport: string; name: string | null; start_time: string; local_date: string; distance_m: number | null; duration_s: number | null; elevation_gain: number | null; avg_hr: number | null; cadence: number | null; calories: number | null; splits: Split[] | null; steps: number | null; ev: string | null; b1: number | null; b5: number | null; b10: number | null; b21: number | null; b42: number | null };

function bestsOf(x: { b1?: unknown; b5?: unknown; b10?: unknown; b21?: unknown; b42?: unknown }, splits?: Split[] | null): Record<string, number> {
  const out: Record<string, number> = {}, f: Record<string, unknown> = { "1k": x.b1, "5k": x.b5, "10k": x.b10, "21k": x.b21, "42k": x.b42 };
  for (const d of BEST_DISTANCES) {
    const t = num(f[d.key]) || bestEffort(splits, d.m);
    if (t && t > 0) out[d.key] = Math.round(t * 10) / 10;
  }
  return out;
}

/** Junta todo el año: Garmin (año completo), lo guardado en la app (deportes corregidos por él) y el historial importado. */
async function collect(year: string, today: string, prev: WState | null): Promise<{ acts: WAct[]; given: WRoutes }> {
  const from = `${year}-01-01`, to = today < `${year}-12-31` ? today : `${year}-12-31`;
  const [{ data }, hist, events, custom, overrides, template, { data: plans }, remote] = await Promise.all([
    db().from("activities").select("id,sport,name,start_time,local_date,distance_m,duration_s,elevation_gain,avg_hr,cadence,calories,splits,steps:raw->list->steps,ev:raw->list->eventType->>typeKey,b1:raw->list->fastestSplit_1000,b5:raw->list->fastestSplit_5000,b10:raw->list->fastestSplit_10000,b21:raw->list->fastestSplit_21098,b42:raw->list->fastestSplit_42195")
      .gte("local_date", from).lte("local_date", to).order("start_time"),
    kvGet<ImportedHistory>("history_import").catch(() => null),
    getEvents(), getCustomSports(), getSportOverrides(), getWeekTemplate(),
    db().from("planned_workouts").select("activity_id").gte("date", from).lte("date", to).not("activity_id", "is", null),
    ((await usingIntervals()) ? icuActivities(from, to) : garmin.yearActivities(year, to)).catch((e) => { console.error("[tu año] lista:", (e as Error).message); return null; }),
  ]);
  // Si el reloj no responde, se conserva lo que ya se había traído; y la primera vez, se espera a que responda
  if (!remote && !prev) throw new Error("Garmin no responde ahora mismo");
  const rows = (data || []) as unknown as AppRow[];
  const planned = new Set(((plans || []) as { activity_id: number }[]).map((p) => Number(p.activity_id)));
  const steps = (s: unknown, cad: unknown, t: number) => num(s) || (num(cad) ? Math.round((num(cad)! * t) / 60) : null);
  type Raw = WAct & { ev?: string | null; hn?: string; plan?: boolean };
  const acts = new Map<number, Raw>();
  for (const r of rows) {
    const t = Number(r.duration_s || 0);
    acts.set(Number(r.id), {
      id: Number(r.id), o: "app", plan: planned.has(Number(r.id)), d: r.local_date, h: localHour(r.start_time), s: r.sport, n: r.name, m: Number(r.distance_m || 0), t, e: Number(r.elevation_gain || 0),
      hr: r.avg_hr, steps: r.sport === "running" ? steps(r.steps, r.cadence, t) : null, kcal: r.calories == null ? null : Number(r.calories), ev: r.ev, ...(r.sport === "running" ? { best: bestsOf(r, r.splits) } : {}),
    });
  }
  const firstApp = rows[0]?.local_date ?? "9999-12-31";
  const old: Raw[] = [];
  for (const it of (remote ?? []) as Obj[]) {
    const id = Number(it.activityId), iso = startIso(it);
    if (!id || acts.has(id) || !iso) continue;
    const local = typeof it.startTimeLocal === "string" ? it.startTimeLocal : null;
    const d = local?.slice(0, 10) ?? localDate(iso), key = (typeKeyOf(it) ?? "other").toLowerCase(), t = num(it.duration) ?? 0;
    if (d < from || d > to || t < 300) continue;
    const name = typeof it.activityName === "string" ? it.activityName : null;
    // Igual que al sincronizar; si el nombre lo dice claro, manda el nombre
    const byName = historySport("", name), base = classifySport(key, iso, [], num(it.distance), { custom, overrides, template });
    const a: Raw = {
      id, o: "garmin", d, h: local ? Number(local.slice(11, 13)) : localHour(iso), s: byName || base, n: name,
      m: num(it.distance) ?? 0, t, e: num(it.elevationGain) ?? 0, hr: num(it.averageHR) ? Math.round(num(it.averageHR)!) : null,
      steps: steps(it.steps, it.averageRunningCadenceInStepsPerMinute, t), kcal: num(it.calories), ev: typeof (it.eventType as Obj | null)?.typeKey === "string" ? String((it.eventType as Obj).typeKey) : null,
      best: bestsOf({ b1: it.fastestSplit_1000, b5: it.fastestSplit_5000, b10: it.fastestSplit_10000, b21: it.fastestSplit_21098, b42: it.fastestSplit_42195 }),
    };
    acts.set(id, a);
    old.push(a);
  }

  if (!remote) for (const a of prev!.acts) if (a.o === "garmin" && a.id != null && !acts.has(a.id)) { const c: Raw = { ...a }; acts.set(a.id, c); old.push(c); }

  // Historial importado: aporta el nombre de verdad (y el deporte de lo anterior a la app), y lo que no esté en Garmin
  const h = (hist?.activities ?? []).filter((a) => a.d >= from && a.d <= to).map((a) => ({ ...a, s: historySport(a.s, a.n) }));
  const known = [...acts.values()], free = new Set(known), fromList = new Set(old);
  const diff = (x: number, y: number, floor: number) => Math.abs(x - y) / Math.max(x, y, floor);
  const pairs = h.flatMap((a, i) => known.filter((g) => g.d === a.d).map((g) => ({ i, g, dm: diff(g.m, a.m, 1000), dt: diff(g.t, a.t, 600) }))).filter((p) => p.dm + p.dt < 0.9 || p.dm < 0.12 || p.dt < 0.12).sort((x, y) => x.dm + x.dt - y.dm - y.dt);
  const used = new Set<number>();
  for (const { i, g } of pairs) {
    if (used.has(i) || !free.has(g)) continue;
    used.add(i); free.delete(g);
    g.hn = h[i].n;
    if ((fromList.has(g) || g.s === "other") && h[i].s !== "other") g.s = h[i].s; // en lo de la app manda lo que él haya corregido
  }
  // Lo que no está en el reloj lleva un id propio (negativo) para poder colgarle su recorrido
  const given: WRoutes = {}, own = (await kvGet<Record<string, LatLon[]>>("history_routes").catch(() => null)) ?? {};
  const extra: Raw[] = h.flatMap((a, i) => {
    if (used.has(i) || a.d >= firstApp) return [];
    const id = -(i + 1), p = own[historyRouteKey(a)];
    if (p) given[id] = { p };
    return [{ id, o: "hist" as const, hn: a.n, d: a.d, h: a.h ?? null, s: a.s, n: a.n, m: a.m, t: a.t, e: a.e, hr: a.hr ?? null, steps: a.st ?? null, kcal: a.kc ?? null }];
  });
  const all = [...acts.values(), ...extra].filter((a) => a.s !== "caminar" && a.s !== "descanso").sort((a, b) => a.d.localeCompare(b.d) || (a.h ?? 12) - (b.h ?? 12));

  // Carreras. Por orden: sus eventos en la app; el nombre que él le puso en Strava (si está, decide); y si no,
  // lo marcado como carrera en el reloj o un nombre que solo puede ser de una carrera (nunca un entreno del plan).
  for (const e of events) {
    const day = all.filter((a) => a.d === e.date && (a.s === "running" || a.s === "hybrid"));
    const want = raceMeters(e.distance, e.name); // un trote corto el día de la carrera no es la carrera
    const ok = want ? day.filter((a) => a.s === "running" && a.m >= want * 0.8) : day;
    const pick = ok.find((a) => a.ev === "race") ?? ok.sort((a, b) => b.t - a.t)[0];
    if (pick) pick.race = e.name;
  }
  for (const a of all) {
    if (a.race || a.o === "garmin" && !remote || (a.s !== "running" && a.s !== "hybrid")) continue;
    if (a.hn != null) { if (a.s === "running" && isRaceName(a.hn)) a.race = a.hn; continue; }
    if (a.ev === "race") a.race = a.n || "Carrera";
    else if (a.s === "running" && !a.plan && a.m >= 3000 && isRaceName(a.n ?? "")) a.race = a.n;
  }
  for (const r of KNOWN_RACES) {
    const a = all.find((x) => x.d === r.d && x.s === "running" && x.m >= r.m * 0.98 && x.m <= r.m * 1.06);
    if (a && !a.race) a.race = r.name;
  }
  // Las mejores marcas del historial importado (las mismas que salen en Mis estadísticas)
  for (const d of BEST_DISTANCES) {
    const b = hist?.bests?.[d.key], act = b && all.find((a) => a.d === b.d && a.s === "running" && a.m >= d.m * 0.98);
    if (b && act && !(act.best?.[d.key] && act.best[d.key] <= b.t)) act.best = { ...act.best, [d.key]: b.t };
  }
  return { acts: all.map(({ ev: _ev, hn: _hn, plan: _plan, ...a }) => a), given };
}

/** Carreras populares conocidas: quien hizo esa distancia ese día la corrió, aunque el reloj la llame "Sevilla Carrera". */
const KNOWN_RACES = [
  { d: "2026-10-18", name: "Media Maratón de Palos", m: 20850 }, // el circuito mide algo menos de 21,1 en el reloj
  { d: "2026-12-13", name: "Media Maratón de Sevilla", m: 21097 },
];

const TRAINING = /activaci|shakeout|rodaje|entren|series|tirada|larga|suave|test|simulacro|ritmo|tempo|fartlek|progresiv|recuper|calentamiento|previ[ao]|antes de|camino a|para la|pre-?(carrera|media|marat)|morning|evening|afternoon|night|lunch/i;
/** El nombre es de una carrera con dorsal, no de un entreno que la menciona. */
export function isRaceName(n: string): boolean {
  return !TRAINING.test(n) && (RACE_NAME.test(n) || /\bcross\b(?!\s*(fit|training))/i.test(n));
}

function thin(track: [number, number][], max = 60): LatLon[] {
  const out: LatLon[] = [], step = Math.max(1, (track.length - 1) / (max - 1));
  for (let i = 0; i < track.length - 0.5; i += step) out.push(track[Math.round(i)]);
  return out;
}

/** Si el archivo del reloj no baja, el recorrido también viene en el detalle de la actividad. */
async function routeFromDetails(id: number): Promise<LatLon[]> {
  const d = (await garminGet(`/activity-service/activity/${id}/details`, { maxChartSize: 1, maxPolylineSize: 400 })) as { geoPolylineDTO?: { polyline?: { lat?: number; lon?: number }[] } } | null;
  return (d?.geoPolylineDTO?.polyline ?? []).flatMap((p) => (num(p.lat) && num(p.lon) ? [[Math.round(p.lat! * 1e5) / 1e5, Math.round(p.lon! * 1e5) / 1e5] as LatLon] : []));
}

async function routeOf(id: number): Promise<WRoutes[string]> {
  const cached = await kvGet<Streams>(`streams:${id}`).catch(() => null);
  if (cached && "track" in cached && cached.track?.length > 8) return { p: thin(cached.track) };
  try {
    const fit = (await usingIntervals()) ? await icuFit(id) : fitBytesFromDownload(await garminGetBytes(`/download-service/files/activity/${id}`));
    const { streams, splits } = parseFit(fit, null), best = bestsOf({}, splits);
    return streams.track.length > 8 ? { p: thin(streams.track), best } : { x: 9, best };
  } catch (e) {
    if (!(await usingIntervals())) { const p = await routeFromDetails(id).catch(() => []); if (p.length > 8) return { p: thin(p) }; }
    throw e;
  }
}

const hasGps = (a: WAct) => a.s === "running" && a.id != null && a.id > 0 && a.m >= 1500;
/** Falta y todavía no se ha intentado lo suficiente: hay que esperar a que esté. */
const untried = (a: WAct, r: WRoutes) => hasGps(a) && !r[a.id!]?.p && (!r[a.id!] || !r[a.id!].at);
/** Falló: se vuelve a probar más tarde, sin bloquear el resumen. */
const retry = (a: WAct, r: WRoutes) => { const x = hasGps(a) ? r[a.id!] : null; return !!x && !x.p && !!x.at && (x.x ?? 0) < 8 && Date.now() - x.at > RETRY_MS; };

/**
 * Prepara (o pone al día) el resumen del año. Los recorridos se bajan de Garmin una sola vez y se van guardando,
 * así que si se acaba el tiempo, la próxima llamada sigue por donde iba.
 */
export async function buildWrapped(year: string, budgetMs: number): Promise<{ pending: number; total: number; busy?: boolean }> {
  const started = Date.now();
  const lock = await kvGet<number>(lockKey(year)).catch(() => null);
  if (lock && Date.now() - lock < LOCK_MS) { const s = await wrappedState(year); return { pending: s?.pending ?? 1, total: s?.total ?? 0, busy: true }; }
  await kvSet(lockKey(year), Date.now());
  try {
    const { acts, given } = await collect(year, localDate(), await wrappedState(year));
    const routes = await wrappedRoutes(year);
    for (const k of Object.keys(routes)) if (Number(k) < 0) delete routes[k];
    Object.assign(routes, given);
    const queue = [...acts.filter((a) => untried(a, routes)).reverse(), ...acts.filter((a) => retry(a, routes))], total = acts.filter(hasGps).length;
    const save = async () => {
      await kvSet(routesKey(year), routes);
      const withBests = acts.map((a) => { const b = a.id != null ? routes[a.id]?.best : null; return b ? { ...a, best: { ...b, ...a.best } } : a; });
      const pending = acts.filter((a) => untried(a, routes)).length;
      if (!pending && acts.length >= MIN_ACTS) await kvSet(readyKey(year), { n: acts.length });
      await kvSet(stateKey(year), { v: VERSION, at: new Date().toISOString(), acts: withBests, pending, total } satisfies WState);
      return { pending, acts: withBests };
    };
    await save();
    let streak = 0;
    while (queue.length && Date.now() - started < budgetMs) {
      const part = queue.splice(0, PARALLEL * 3);
      for (let i = 0; i < part.length; i += PARALLEL) {
        await Promise.all(part.slice(i, i + PARALLEL).map(async (a) => {
          const old = routes[a.id!];
          try { routes[a.id!] = { ...(await routeOf(a.id!)), at: Date.now() }; streak = 0; }
          catch (e) { streak++; routes[a.id!] = { x: old?.at ? (old.x ?? 0) + 1 : 1, at: Date.now(), err: (e as Error).message.slice(0, 160) }; }
        }));
      }
      // Garmin no está dando archivos: se deja lo que falta para dentro de un rato y se enseña el resto
      if (streak >= 8) { for (const a of queue.splice(0)) if (untried(a, routes)) routes[a.id!] = { x: 1, at: Date.now(), err: "Garmin no respondía" }; }
      await kvSet(lockKey(year), Date.now());
      await save();
    }
    const end = await save();
    if (!end.pending) await ensureCoachLine(year, end.acts).catch((e) => console.error("[tu año] frase:", (e as Error).message));
    return { pending: end.pending, total };
  } finally {
    await kvSet(lockKey(year), 0).catch(() => null);
  }
}

/** En cada sincronización automática: lo prepara la primera vez y lo rehace si hay actividades nuevas. Tras el 5 de enero queda cerrado. */
export async function keepWrapped(budgetMs = 120_000): Promise<string | null> {
  const today = localDate(), year = wrappedSeason(today);
  if (!year || (today.slice(5) > "01-05" && today.slice(5) < "12-15")) return null;
  const s = await wrappedState(year);
  if (!(await enoughForWrapped(year, s))) return null;
  if (s && !s.pending && !(await isStale(year, s)) && !(await retryDue(year, s))) return null;
  const r = await buildWrapped(year, budgetMs);
  return r.busy ? null : `tu año ${year}: ${r.total - r.pending}/${r.total} recorridos`;
}

const retryDue = async (year: string, s: WState) => { const r = await wrappedRoutes(year); return s.acts.some((a) => retry(a, r)); };

/** Hay algo nuevo desde la última vez. */
export async function isStale(year: string, s: WState): Promise<boolean> {
  const { data } = await db().from("activities").select("id,sport").gte("local_date", `${year}-01-01`).lte("local_date", `${year}-12-31`).order("start_time", { ascending: false }).limit(15);
  const have = new Map(s.acts.map((a) => [a.id, a.s]));
  return ((data || []) as { id: number; sport: string }[]).some((r) => !["caminar", "descanso"].includes(r.sport) && (r.sport === "other" ? !have.has(Number(r.id)) : have.get(Number(r.id)) !== r.sport));
}
