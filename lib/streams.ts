import "server-only";
import { db, kvGet, kvSet } from "./db";
import { garmin, garminGetBytes } from "./garmin";
import { fitBytesFromDownload, parseFit, Streams } from "./fit";
import { icuFit, icuHr, usingIntervals } from "./intervals-source";

const RETRY_MS = 6 * 60 * 60 * 1000;

/** Límites de zonas de FC de Garmin (Z1..Z5). Se guardan una semana. */
export async function getZoneFloors(): Promise<number[] | null> {
  const cached = await kvGet<{ floors: number[] | null; at: string }>("hr_zones");
  if (cached && Date.now() - Date.parse(cached.at) < 7 * 864e5) return cached.floors;
  let floors: number[] | null = null;
  try {
    if (!(await usingIntervals())) floors = extractZoneFloors(await garmin.heartRateZones());
  } catch {
    floors = null;
  }
  if (!floors) {
    // Plan B: porcentajes de la FC máxima más alta registrada
    const { data } = await db().from("activities").select("max_hr").order("max_hr", { ascending: false, nullsFirst: false }).limit(1);
    const max = Number(data?.[0]?.max_hr) || 190;
    floors = [0.5, 0.6, 0.7, 0.8, 0.9].map((p) => Math.round(max * p));
  }
  await kvSet("hr_zones", { floors, at: new Date().toISOString() });
  return floors;
}

/** FC máxima, en reposo, umbral y método de zonas que tiene configurados en Garmin. */
export function extractGarminHr(raw: unknown): { max_hr: number | null; rest_hr: number | null; lthr: number | null; method: string | null } | null {
  const list: Record<string, unknown>[] = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw as Record<string, unknown>] : [];
  const pick = list.find((z) => String(z.sport).toUpperCase() === "RUNNING") ?? list.find((z) => String(z.sport).toUpperCase() === "DEFAULT") ?? list[0];
  if (!pick) return null;
  const n = (k: string) => (typeof pick[k] === "number" && (pick[k] as number) > 0 ? Math.round(pick[k] as number) : null);
  const m = String(pick.trainingMethod ?? "").toUpperCase();
  const method = m.includes("LACTATE") ? "umbral (%LTHR)" : m.includes("RESERVE") ? "reserva (%FCR)" : m.includes("MAX") ? "FC máxima (%FC máx.)" : m ? m.toLowerCase() : null;
  const out = { max_hr: n("maxHeartRateUsed"), rest_hr: n("restingHeartRateUsed"), lthr: n("lactateThresholdHeartRateUsed"), method };
  return out.max_hr || out.rest_hr || out.lthr ? out : null;
}

/** Actualiza tus datos de pulso con lo que tienes en Garmin y renueva las zonas (una vez al día). */
export async function syncGarminHr(force = false): Promise<boolean> {
  const last = await kvGet<string>("garmin_hr_at");
  if (!force && last && Date.now() - Date.parse(last) < 20 * 3600e3) return false;
  if ((await usingIntervals())) {
    // Otros relojes: FC máx., umbral y reposo de su perfil de Intervals.icu; zonas por % de la FC máx.
    const icu = await icuHr();
    await kvSet("garmin_hr_at", new Date().toISOString());
    // Si la FC máx. de Intervals es imposible (más baja que la que ha marcado de verdad corriendo), manda la real
    const { data: top } = await db().from("activities").select("max_hr").not("max_hr", "is", null).gte("local_date", new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)).order("max_hr", { ascending: false }).limit(3);
    const seen = ((top || []) as { max_hr: number }[]).map((r) => Number(r.max_hr)).filter((x) => x > 120 && x < 230);
    const observed = seen.length ? seen[Math.min(1, seen.length - 1)] : null; // la 2.ª más alta (evita un pico erróneo)
    let hr = icu;
    if (observed && (!icu?.max_hr || icu.max_hr < observed)) {
      hr = { max_hr: observed, rest_hr: icu?.rest_hr ?? null, lthr: icu?.lthr && icu.lthr > observed * 0.8 ? icu.lthr : null };
    }
    if (!hr) return false;
    if (hr.max_hr) await kvSet("hr_zones", { floors: [0.5, 0.6, 0.7, 0.8, 0.9].map((p) => Math.round((hr.max_hr as number) * p)), at: new Date().toISOString() });
    const { getAthlete, saveAthlete } = await import("./kvdata");
    const a = await getAthlete();
    await saveAthlete({ ...a, max_hr: hr.max_hr ?? a.max_hr, rest_hr: hr.rest_hr ?? a.rest_hr ?? null, lthr: hr.lthr ?? a.lthr ?? null, zones_method: a.zones_method ?? "FC máxima (%FC máx.)", garmin_at: new Date().toISOString() });
    return true;
  }
  const raw = await garmin.heartRateZones();
  await kvSet("garmin_hr_at", new Date().toISOString());
  const floors = extractZoneFloors(raw);
  if (floors) await kvSet("hr_zones", { floors, at: new Date().toISOString() });
  const hr = extractGarminHr(raw);
  if (!hr) return false;
  const { getAthlete, saveAthlete } = await import("./kvdata");
  const a = await getAthlete();
  await saveAthlete({ ...a, max_hr: hr.max_hr ?? a.max_hr, rest_hr: hr.rest_hr ?? a.rest_hr ?? null, lthr: hr.lthr ?? a.lthr ?? null, zones_method: hr.method ?? a.zones_method ?? null, garmin_at: new Date().toISOString() });
  return true;
}

export function extractZoneFloors(raw: unknown): number[] | null {
  const list: Record<string, unknown>[] = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw as Record<string, unknown>] : [];
  const valid = list.filter((z) => typeof z?.zone1Floor === "number" && typeof z?.zone5Floor === "number");
  const pick = valid.find((z) => String(z.sport).toUpperCase() === "RUNNING") ?? valid.find((z) => String(z.sport).toUpperCase() === "DEFAULT") ?? valid[0];
  if (!pick) return null;
  return [1, 2, 3, 4, 5].map((k) => Number(pick[`zone${k}Floor`]));
}

/** Devuelve el mapa y las series de una actividad; la primera vez las descarga del .fit de Garmin. */
export async function ensureStreams(activityId: number): Promise<Streams | null> {
  const key = `streams:${activityId}`;
  const cached = await kvGet<Streams | { error: string; at: string }>(key);
  if (cached && "v" in cached && cached.v === 6) return cached;
  if (cached && "error" in cached && Date.now() - Date.parse(cached.at) < RETRY_MS) return null;
  try {
    const fit = (await usingIntervals()) ? await icuFit(activityId) : fitBytesFromDownload(await garminGetBytes(`/download-service/files/activity/${activityId}`));
    const { streams, splits, segments } = parseFit(fit, await getZoneFloors());
    await kvSet(key, streams);
    // En hybrid/CrossFit los parciales por km no tienen sentido (hay pausas): se guardan los tramos de carrera
    const { data: act } = await db().from("activities").select("sport").eq("id", activityId).maybeSingle();
    const gym = act?.sport === "hybrid" || act?.sport === "crossfit";
    const best = gym && segments.length >= 2 ? segments : splits;
    if (best.length) await db().from("activities").update({ splits: best }).eq("id", activityId);
    return streams;
  } catch (e) {
    await kvSet(key, { error: (e as Error).message, at: new Date().toISOString() });
    return null;
  }
}
