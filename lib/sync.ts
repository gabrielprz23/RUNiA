import "server-only";
import { db, kvGet, kvSet } from "./db";
import { garmin, asArray, recordsByDate, pickNum, pickStr, bodyBatteryMax } from "./garmin";
import { normalizeActivity, PlanHint } from "./activity-map";
import { getCustomSports, getShoes, getSportOverrides, getWeekTemplate, saveShoes } from "./kvdata";
import { addDays, localDate } from "./dates";
import { analyzeActivity } from "./coach/analyze";
import { waitForBoard } from "./coach/board-wait";
import { ensureStreams } from "./streams";
import { refreshVo2 } from "./race-estimate";
import { sendPush } from "./push";
import { partOf, pickPart } from "./race-day";
import { icuActivities, icuWellness, usingIntervals } from "./intervals-source";

export interface SyncResult {
  nuevas: number;
  actualizadas: number;
  analizadas: number;
  dias_salud: number;
  errores: string[];
}

const FIRST_IMPORT_DAYS = 60;

/**
 * Sincroniza. Con analyze: "later" no analiza aquí: devuelve en `toAnalyze` qué hay que analizar,
 * para lanzarlo con after() (el análisis puede tardar más de un minuto).
 */
export async function syncGarmin(opts: { analyze?: boolean | "later" } = {}): Promise<SyncResult & { toAnalyze?: number[] }> {
  const result: SyncResult = { nuevas: 0, actualizadas: 0, analizadas: 0, dias_salud: 0, errores: [] };
  const today = localDate();
  const last = await kvGet<{ at: string }>("last_sync");
  const firstRun = !last;
  const from = firstRun ? addDays(today, -FIRST_IMPORT_DAYS) : addDays(localDate(last.at), -2);

  // ---- Actividades ----
  const newIds: number[] = [];
  try {
    const { data: plans } = await db().from("planned_workouts").select("date,sport,slot").gte("date", from);
    const hints = (plans || []) as PlanHint[];
    const [custom, overrides, template] = await Promise.all([getCustomSports(), getSportOverrides(), getWeekTemplate()]);
    const sportCtx = { custom, overrides, template };
    const icu = (await usingIntervals());
    const list = icu ? await icuActivities(from, today) : asArray(await garmin.searchActivities(from, today, firstRun ? 200 : 50));
    // De la más antigua a la más nueva: el día de carrera hay que saber qué fue antes y qué después
    list.sort((a, b) => String(a.startTimeLocal ?? "").localeCompare(String(b.startTimeLocal ?? "")));

    const ids = list.map((a) => Number(a.activityId)).filter(Boolean);
    const { data: existingRows } = ids.length
      ? await db().from("activities").select("id,sport,rpe,feel").in("id", ids)
      : { data: [] as { id: number; sport: string; rpe: number | null; feel: string | null }[] };
    const existing = new Map((existingRows || []).map((r) => [Number(r.id), r]));

    for (const item of list) {
      const id = Number(item.activityId);
      if (!id) continue;
      const known = existing.get(id);
      let details: Record<string, unknown> | null = null;
      // En la primera importación solo pedimos el detalle de lo reciente (si no, no da tiempo)
      const recent = String(item.startTimeLocal || "").slice(0, 10) >= addDays(today, -14);
      if (!icu && !known && (!firstRun || recent)) {
        try {
          details = (await garmin.activity(id)) as Record<string, unknown>;
        } catch (e) {
          result.errores.push(`detalle ${id}: ${(e as Error).message}`);
        }
      }
      const row = normalizeActivity(item, details, hints, sportCtx);
      if (!row) continue;

      if (known) {
        // No pisamos lo que hayas corregido tú en la app
        const { sport: _s, rpe, feel, raw: _r, ...metrics } = row;
        const patch: Record<string, unknown> = { ...metrics };
        if (known.rpe == null && rpe != null) patch.rpe = rpe;
        if (known.feel == null && feel != null) patch.feel = feel;
        const { error } = await db().from("activities").update(patch).eq("id", id);
        if (error) result.errores.push(`update ${id}: ${error.message}`);
        else result.actualizadas++;
      } else {
        const { error } = await db().from("activities").insert(row);
        if (error) {
          result.errores.push(`insert ${id}: ${error.message}`);
          continue;
        }
        result.nuevas++;
        await linkToPlan(row.id, row.local_date, row.sport, { distance_m: row.distance_m == null ? null : Number(row.distance_m), start: String(row.start_time) });
        // En la primera importación solo analizamos lo de los últimos 2 días
        if (!firstRun || row.local_date >= addDays(today, -2)) newIds.push(row.id);
      }
    }
  } catch (e) {
    result.errores.push(`actividades: ${(e as Error).message}`);
  }

  // ---- Salud diaria ----
  try {
    // Una vez: rehacer los últimos 30 días con la lectura mejorada (FC en reposo y Body Battery)
    const backfill = !(await kvGet<boolean>("wellness_v2"));
    result.dias_salud = await syncWellness(firstRun || backfill ? addDays(today, -30) : addDays(today, -3), today);
    if (backfill) await kvSet("wellness_v2", true);
  } catch (e) {
    result.errores.push(`salud: ${(e as Error).message}`);
  }

  await refreshVo2().catch(() => null); // para la estimación de carrera (una vez al día)

  await kvSet("last_sync", { at: new Date().toISOString(), result });

  // ---- Análisis del entrenador (máximo 3 por sincronización) ----
  if (opts.analyze === "later") return { ...result, toAnalyze: newIds };
  if (opts.analyze !== false) {
    const r = await runAnalyses(newIds);
    result.analizadas = r.analizadas;
    result.errores.push(...r.errores);
  }
  return result;
}

/** Marca como hecho el entreno planificado de ese día y deporte. */
async function linkToPlan(activityId: number, date: string, sport: string, act: { distance_m: number | null; start: string }) {
  const { data } = await db().from("planned_workouts").select("id,sport,status,target,activity_id").eq("date", date).eq("sport", sport);
  const all = (data || []) as { id: string; sport: string; status: string; target: Record<string, unknown> | null; activity_id: number | null }[];
  const open = all.filter((p) => !p.activity_id && ["planned", "changed"].includes(p.status));
  let match: (typeof all)[number] | null = open[0] ?? null;
  // Día de carrera: calentamiento, carrera y enfriamiento llegan por separado
  const race = all.find((p) => partOf(p) === "carrera");
  if (race || all.some(partOf)) {
    const raceAct = race?.activity_id ? (await db().from("activities").select("start_time").eq("id", race.activity_id).maybeSingle()).data : null;
    match = pickPart(all.filter((p) => p.activity_id || open.includes(p)), act, raceAct ? String(raceAct.start_time) : null);
  }
  // Calentó en una actividad aparte y la sesión se quedó con ella: pasa a la que de verdad se parece a lo planificado
  if (!match && sport === "running" && !all.some(partOf) && act.distance_m) {
    const p = all.find((x) => x.activity_id && Number(x.target?.distancia_km) > 0), want = Number(p?.target?.distancia_km) * 1000;
    if (p) {
      const { data: old } = await db().from("activities").select("distance_m").eq("id", p.activity_id).maybeSingle(), had = Number(old?.distance_m ?? 0);
      if (had < want * 0.5 && Math.abs(act.distance_m - want) < Math.abs(had - want) * 0.6) match = p;
    }
  }
  if (match) {
    await db()
      .from("planned_workouts")
      .update({ status: "done", activity_id: activityId, updated_at: new Date().toISOString() })
      .eq("id", match.id);
    // Sus kilómetros van a la zapatilla que recomendó el entrenador (si no la ha cambiado él a mano)
    const pick = (match.target as { zapatilla?: string } | null)?.zapatilla;
    if (pick) {
      const shoes = await getShoes();
      const shoe = shoes.shoes.find((s) => s.name === pick && !s.retired);
      if (shoe && !shoes.assign[String(activityId)]) await saveShoes({ ...shoes, assign: { ...shoes.assign, [String(activityId)]: shoe.id } });
    }
  }
}

export async function syncWellness(from: string, to: string): Promise<number> {
  if ((await usingIntervals())) {
    const rows = await icuWellness(from, to);
    if (rows.length) {
      const { error } = await db().from("wellness_daily").upsert(rows);
      if (error) throw new Error(error.message);
    }
    return rows.length;
  }
  const [daily, hrv, sleep, bb] = await Promise.allSettled([
    garmin.dailySummaries(from, to),
    garmin.hrvDaily(from, to),
    garmin.sleepSummaries(from, to),
    garmin.bodyBatteryDaily(from, to),
  ]);
  const dailyBy = daily.status === "fulfilled" ? recordsByDate(daily.value) : new Map();
  const hrvBy = hrv.status === "fulfilled" ? recordsByDate(hrv.value) : new Map();
  const sleepBy = sleep.status === "fulfilled" ? recordsByDate(sleep.value) : new Map();
  const bbBy = bb.status === "fulfilled" ? recordsByDate(bb.value) : new Map();
  const dates = new Set<string>([...dailyBy.keys(), ...hrvBy.keys(), ...sleepBy.keys(), ...bbBy.keys()]);

  const rows = [...dates].map((date) => {
    const d = dailyBy.get(date);
    const h = hrvBy.get(date);
    const s = sleepBy.get(date);
    const b = bbBy.get(date);
    return {
      date,
      resting_hr: int(pickNum(d, "restingHeartRate", "restingHeartRateValue", "restingHR", "currentDayRestingHeartRate") ?? pickNum(s, "restingHeartRate")),
      stress_avg: int(pickNum(d, "averageStressLevel", "avgStressLevel", "overallStressLevel")),
      body_battery_high: int(pickNum(d, "bodyBatteryHighestValue", "highestBodyBattery", "bodyBatteryHighValue", "maxBodyBattery") ?? bodyBatteryMax(b) ?? bodyBatteryMax(d)),
      body_battery_low: int(pickNum(d, "bodyBatteryLowestValue", "lowestBodyBattery", "bodyBatteryLowValue", "minBodyBattery")),
      hrv_last_night: int(pickNum(h, "lastNightAvg", "lastNight")),
      hrv_weekly_avg: int(pickNum(h, "weeklyAvg")),
      hrv_status: pickStr(h, "status", "hrvStatus"),
      sleep_seconds: int(pickNum(s, "sleepTimeSeconds", "totalSleepSeconds")),
      sleep_score: int(pickNum(s, "overall", "sleepScore", "overallScore")),
      raw: { daily: d ?? null, hrv: h ?? null, sleep: s ?? null },
      updated_at: new Date().toISOString(),
    };
  });

  // Plan B para la FC en reposo de los últimos días: el informe de pulso de cada día
  for (const r of rows.filter((x) => x.resting_hr == null && x.date >= addDays(to, -6))) {
    try {
      r.resting_hr = int(pickNum(await garmin.dailyHeartRate(r.date), "restingHeartRate", "restingHeartRateValue"));
    } catch { /* sin dato ese día */ }
  }

  if (rows.length) {
    const { error } = await db().from("wellness_daily").upsert(rows);
    if (error) throw new Error(error.message);
  }
  return rows.length;
}

function int(v: number | null): number | null {
  return v == null ? null : Math.round(v);
}

/** Analiza las actividades nuevas y reintenta las de los últimos días que se quedaron sin análisis. */
export async function runAnalyses(newIds: number[]): Promise<{ analizadas: number; errores: string[] }> {
  const out = { analizadas: 0, errores: [] as string[] };
  const today = localDate();
  const { data: pending } = await db().from("activities").select("id").is("analysis", null).gte("local_date", addDays(today, -3)).order("start_time", { ascending: false }).limit(8);
  const retry = ((pending || []) as { id: number }[]).map((r) => Number(r.id)).filter((id) => !newIds.includes(id));
  let done = 0;
  for (const id of [...newIds.slice(-3), ...retry]) {
    if (done >= 3) break;
    try {
      // Hybrid y CrossFit: el análisis espera a la pizarra
      if (await waitForBoard(id)) continue;
      done++;
      await ensureStreams(id); // parciales por km para el análisis
      const a = await analyzeActivity(id);
      out.analizadas++;
      if (a.mensaje) await sendPush("Análisis de tu entreno", a.mensaje, `/actividades/${id}`).catch(() => 0);
    } catch (e) {
      out.errores.push(`análisis ${id}: ${(e as Error).message}`);
    }
  }
  if (out.errores.length) await kvSet("last_analysis_errors", { at: new Date().toISOString(), errores: out.errores }).catch(() => null);
  return out;
}
