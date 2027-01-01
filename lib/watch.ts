import "server-only";
import { getSentIndex, sendable } from "./intervals";
import { localDate } from "./dates";
import { myWatch } from "./watch-brand";
import type { PlannedWorkout } from "./types";

/** Para las pantallas: devuelve, por sesión, si se puede mandar al reloj y cuándo se mandó. */
export async function watchInfo(): Promise<(p: PlannedWorkout) => { id: string; sentAt: string | null; failed?: boolean } | null> {
  // El icono sale aunque falten las claves: al tocarlo, el error explica qué falta
  const index = await getSentIndex().catch(() => ({} as Awaited<ReturnType<typeof getSentIndex>>));
  const today = localDate();
  // Relojes que no admiten sesiones (Polar…): no se ofrece un envío que no va a llegar
  if ((await myWatch().catch(() => null))?.sesiones === "no") return () => null;
  return (p) => (sendable(p, today) ? { id: p.id, sentAt: index[p.id]?.hash === "sin-pasos" || index[p.id]?.ok === false ? null : index[p.id]?.at ?? null, failed: index[p.id]?.hash === "sin-pasos" || index[p.id]?.ok === false } : null);
}
