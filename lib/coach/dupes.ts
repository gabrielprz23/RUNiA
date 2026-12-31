import "server-only";
import { db } from "../db";
import { addDays, localDate } from "../dates";
import { duplicateIds, type DupeRow } from "../plan-dupes";

/** Quita del plan las sesiones repetidas de hoy en adelante que sigan pendientes. Devuelve cuántas. */
export async function dropDuplicatePlans(): Promise<number> {
  const today = localDate();
  const { data } = await db().from("planned_workouts").select("id,date,slot,sport,title,target,updated_at").gte("date", today).lte("date", addDays(today, 27)).in("status", ["planned", "changed"]).is("activity_id", null);
  const ids = duplicateIds((data || []) as DupeRow[]);
  if (ids.length) await db().from("planned_workouts").delete().in("id", ids);
  return ids.length;
}
