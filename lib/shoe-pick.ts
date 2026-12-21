import type { ShoeData } from "./kvdata";
import { SHOE_SPORTS, shoeFits, shoeUses } from "./shoe-types";

/** Deja en target.zapatilla solo el nombre exacto de una zapatilla activa que valga para ese deporte (o lo quita). */
export function cleanShoePick(target: Record<string, unknown> | null | undefined, shoes: ShoeData, sport: string | undefined): Record<string, unknown> | null | undefined {
  if (!target || typeof target !== "object") return target;
  const raw = String(target.zapatilla ?? "").trim().toLowerCase();
  const { zapatilla: _drop, ...rest } = target as Record<string, unknown>;
  if (!raw || !sport || !SHOE_SPORTS.includes(sport)) return rest;
  const active = shoes.shoes.filter((s) => !s.retired);
  let fit = active.filter((s) => shoeFits(s, sport));
  // Si no tiene ninguna marcada para hybrid o CrossFit, vale una de running
  if (!fit.some((s) => shoeUses(s).length) && (sport === "hybrid" || sport === "crossfit")) fit = active.filter((s) => shoeFits(s, sport) || shoeFits(s, "running"));
  const hit = fit.find((s) => s.name.toLowerCase() === raw) ?? fit.find((s) => raw.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(raw));
  return hit ? { ...rest, zapatilla: hit.name } : rest;
}
