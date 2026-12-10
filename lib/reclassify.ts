import "server-only";
import { db, kvGet, kvSet } from "./db";
import { rawTypeKey } from "./activity-map";
import { sportFromGarmin } from "./sports";
import { getCustomSports, getSportOverrides } from "./kvdata";

/** Una vez (y de nuevo si se añade un deporte): las actividades guardadas como "Otro" se reconocen con el catálogo nuevo. */
export async function reclassifyOthersOnce(force = false): Promise<number> {
  if (!force && (await kvGet<boolean>("sports_reclassify_v1"))) return 0;
  const [custom, overrides] = await Promise.all([getCustomSports(), getSportOverrides()]);
  const { data } = await db().from("activities").select("id,raw").eq("sport", "other").limit(500);
  let n = 0;
  for (const r of (data || []) as { id: number; raw: unknown }[]) {
    const tk = (rawTypeKey(r.raw) ?? "").toLowerCase();
    if (!tk || tk.includes("run")) continue;
    const sport = overrides[tk] ?? sportFromGarmin(tk, custom);
    if (sport && sport !== "other") {
      await db().from("activities").update({ sport }).eq("id", r.id);
      n++;
    }
  }
  await kvSet("sports_reclassify_v1", true);
  return n;
}
