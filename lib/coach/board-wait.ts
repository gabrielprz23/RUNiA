import "server-only";
import { db } from "../db";
import { getBoard } from "../kvdata";
import { sendPush } from "../push";
import { sportLabel } from "../sports";

/** Deportes que no se analizan hasta que se sube la pizarra: sin ella el entrenador solo ve el pulso y los tramos de carrera. */
export const BOARD_SPORTS = ["hybrid", "crossfit"];
export const needsBoard = (sport: string) => BOARD_SPORTS.includes(sport);

/**
 * Si es un hybrid/CrossFit sin pizarra, no se analiza todavía: el entrenador le pide la foto (una sola vez).
 * Devuelve true si hay que esperar.
 */
export async function waitForBoard(activityId: number): Promise<boolean> {
  const { data: a } = await db().from("activities").select("id,sport,duration_s,elapsed_s,avg_hr").eq("id", activityId).maybeSingle();
  if (!a || !needsBoard(a.sport)) return false;
  if (await getBoard(activityId)) return false;
  // La clave es única: si dos sincronizaciones coinciden, solo una consigue apuntarla y mandar el mensaje
  const { error } = await db().from("kv").insert({ key: `board_request:${activityId}`, value: true });
  if (!error) {
    const min = Math.round(Number(a.elapsed_s || a.duration_s || 0) / 60);
    const facts = [min ? `${min} min` : "", a.avg_hr ? `${a.avg_hr} ppm de media` : ""].filter(Boolean).join(", ");
    const msg = `¡Entreno hecho! ${sportLabel(a.sport)} terminado${facts ? ` (${facts})` : ""}. En cuanto subas la foto de la pizarra te hago el análisis completo.`;
    await db().from("messages").insert({ role: "coach", kind: "board_request", content: msg, meta: { activity_id: activityId } });
    await sendPush("¡Entreno hecho!", `Sube la foto de la pizarra y te analizo el ${sportLabel(a.sport)}.`, `/actividades/${activityId}#pizarra`).catch(() => 0);
  }
  return true;
}
