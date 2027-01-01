import "server-only";
import { kvGet } from "./db";
import { usingIntervals } from "./intervals-source";
import { findWatch, type Watch } from "./watches";

/** El reloj de la persona. Si no lo ha dicho (cuentas de antes), se deduce de dónde salen sus datos. */
export async function myWatch(): Promise<Watch> {
  const icu = await usingIntervals().catch(() => false), w = findWatch(await kvGet<string>("reloj").catch(() => null));
  return w && (w.id === "garmin") === !icu ? w : findWatch(icu ? "otra" : "garmin")!;
}
