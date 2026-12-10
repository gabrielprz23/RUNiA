import { NextResponse } from "next/server";
import { garmin, asArray } from "@/lib/garmin";
import { addDays, localDate } from "@/lib/dates";

// Muestra un trozo de lo que devuelve Garmin para poder ajustar la lectura de datos.
export async function GET() {
  const today = localDate();
  const from = addDays(today, -3);
  const out: Record<string, unknown> = {};
  try {
    const list = asArray(await garmin.searchActivities(addDays(today, -14), today, 3));
    out.actividades = list.slice(0, 2);
    if (list[0]?.activityId) out.detalle = await garmin.activity(String(list[0].activityId));
  } catch (e) { out.actividades_error = (e as Error).message; }
  for (const [k, fn] of Object.entries({
    resumen_diario: () => garmin.dailySummaries(from, today),
    vfc: () => garmin.hrvDaily(from, today),
    sueno: () => garmin.sleepSummaries(from, today),
    body_battery: () => garmin.bodyBatteryDaily(from, today),
  })) {
    try { out[k] = await fn(); } catch (e) { out[`${k}_error`] = (e as Error).message; }
  }
  const text = JSON.stringify(out, null, 2);
  return new NextResponse(text.length > 60000 ? text.slice(0, 60000) + "\n…(recortado)" : text, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
