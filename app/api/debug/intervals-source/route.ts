import { NextResponse } from "next/server";
import { icuActivities, icuFit, icuHr, icuVo2, icuWellness, dataSource } from "@/lib/intervals-source";
import { normalizeActivity } from "@/lib/activity-map";
import { parseFit } from "@/lib/fit";
import { addDays, localDate } from "@/lib/dates";

export const maxDuration = 60;

// Prueba de SOLO LECTURA de Intervals.icu como fuente (no guarda nada): qué llegaría a la app.
export async function GET() {
  const today = localDate();
  const out: Record<string, unknown> = { fuente_actual: (await dataSource()) };
  try {
    const acts = await icuActivities(addDays(today, -21), today);
    out.actividades = acts.length;
    out.muestra = acts.slice(-6).map((a) => {
      const r = normalizeActivity(a, null, []);
      return r && { id: r.id, fecha: r.local_date, tipo: r.garmin_type, deporte: r.sport, km: r.distance_m ? Math.round(r.distance_m / 10) / 100 : null, min: r.duration_s ? Math.round(r.duration_s / 60) : null, fc: r.avg_hr, origen: a.source };
    });
    const run = [...acts].reverse().find((a) => (a.activityType as { typeKey?: string })?.typeKey === "running");
    if (run) {
      try {
        const { streams, splits } = parseFit(await icuFit(Number(run.activityId)), null);
        out.fit = { actividad: run.activityId, vueltas: streams.laps?.items.length ?? 0, parciales_km: splits.length, puntos: streams.series.t.length, mapa: streams.track.length > 0 };
      } catch (e) { out.fit_error = (e as Error).message; }
    }
  } catch (e) { out.actividades_error = (e as Error).message; }
  try {
    const w = await icuWellness(addDays(today, -7), today);
    out.salud = w.map((r) => ({ fecha: r.date, reposo: r.resting_hr, vfc: r.hrv_last_night, sueno_h: r.sleep_seconds ? Math.round(r.sleep_seconds / 360) / 10 : null, nota_sueno: r.sleep_score }));
  } catch (e) { out.salud_error = (e as Error).message; }
  out.pulso = await icuHr().catch((e) => ({ error: (e as Error).message }));
  out.vo2max = await icuVo2().catch((e) => ({ error: (e as Error).message }));
  return NextResponse.json(out);
}
