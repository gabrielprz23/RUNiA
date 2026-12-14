import type { ShoeData } from "./kvdata";

/** Deja en target.zapatilla solo el nombre exacto de una zapatilla activa (o lo quita). */
export function cleanShoePick(target: Record<string, unknown> | null | undefined, shoes: ShoeData, sport: string | undefined): Record<string, unknown> | null | undefined {
  if (!target || typeof target !== "object") return target;
  const raw = String(target.zapatilla ?? "").trim().toLowerCase();
  const { zapatilla: _drop, ...rest } = target as Record<string, unknown>;
  if (!raw || sport !== "running") return rest;
  const active = shoes.shoes.filter((s) => !s.retired);
  const hit = active.find((s) => s.name.toLowerCase() === raw) ?? active.find((s) => raw.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(raw));
  return hit ? { ...rest, zapatilla: hit.name } : rest;
}
