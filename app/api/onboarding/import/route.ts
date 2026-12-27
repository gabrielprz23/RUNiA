import { NextResponse } from "next/server";
import { db, kvSet } from "@/lib/db";
import { garmin, asArray } from "@/lib/garmin";
import { normalizeActivity } from "@/lib/activity-map";
import { getCustomSports, getSportOverrides, getWeekTemplate } from "@/lib/kvdata";
import { addDays, localDate } from "@/lib/dates";
import { syncWellness } from "@/lib/sync";
import { syncGarminHr } from "@/lib/streams";
import { computeCapabilities } from "@/lib/capabilities";
import { icuActivities, usingIntervals } from "@/lib/intervals-source";

export const maxDuration = 60;

const CHUNK_DAYS = 46;
const CHUNKS = 8; // ~1 año hacia atrás

/** Bienvenida: trae el historial de Garmin por trozos (sin análisis). Al terminar devuelve lo que se ve de él. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const chunk = Math.max(0, Math.min(CHUNKS - 1, Number(body?.chunk) || 0));
  const today = localDate();
  const to = addDays(today, -chunk * CHUNK_DAYS);
  const from = addDays(to, -(CHUNK_DAYS - 1));
  let nuevas = 0;
  const errores: string[] = [];
  try {
    if (chunk === 0) {
      await syncGarminHr(true).catch((e) => errores.push(`pulso: ${(e as Error).message}`));
      await syncWellness(addDays(today, -30), today).catch((e) => errores.push(`salud: ${(e as Error).message}`));
    }
    const [custom, overrides, template] = await Promise.all([getCustomSports(), getSportOverrides(), getWeekTemplate()]);
    const list = (await usingIntervals()) ? await icuActivities(from, to) : asArray(await garmin.searchActivities(from, to, 500));
    const ids = list.map((a) => Number(a.activityId)).filter(Boolean);
    const { data: existing } = ids.length ? await db().from("activities").select("id").in("id", ids) : { data: [] };
    const known = new Set((existing || []).map((r) => Number(r.id)));
    const rows = list.map((item) => normalizeActivity(item, null, [], { custom, overrides, template })).filter((r): r is NonNullable<typeof r> => !!r && !known.has(r.id));
    if (rows.length) {
      const { error } = await db().from("activities").insert(rows);
      if (error) errores.push(error.message);
      else nuevas = rows.length;
    }
  } catch (e) {
    errores.push((e as Error).message);
  }
  const last = chunk === CHUNKS - 1;
  // Con Intervals la FC máx. se comprueba con sus entrenos reales: se repite cuando ya está todo el historial
  if (last && (await usingIntervals())) await syncGarminHr(true).catch((e) => errores.push(`pulso: ${(e as Error).message}`));
  if (last) await kvSet("last_sync", { at: new Date().toISOString(), result: { nuevas, bienvenida: true } });
  return NextResponse.json({ chunk, total: CHUNKS, desde: from, nuevas, errores, capacidades: last ? await computeCapabilities() : null });
}
