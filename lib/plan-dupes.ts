// La misma sesión dos veces el mismo día: pasa cuando el entrenador convierte en una sola las dos que había
// (o crea la nueva sin quitar la vieja). Sin dependencias de servidor.
import { cleanBlocks } from "./strength";
import { partOf } from "./race-day";

export interface DupeRow { id: string; date: string; slot: string; sport: string; title: string; target?: Record<string, unknown> | null; updated_at?: string | null }

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Cuánto trae la sesión: ejercicios o pasos. */
const content = (r: DupeRow) => (cleanBlocks(r.target?.bloques) ?? []).reduce((n, b) => n + b.ejercicios.length, 0) + (Array.isArray(r.target?.pasos) ? r.target.pasos.length : 0);

/**
 * Las que sobran: mismo día, mismo hueco, mismo deporte y mismo título. Se queda la más completa y, si empatan, la última que se tocó.
 * Mañana y tarde son dos entrenos de verdad, y las partes de una carrera no se tocan.
 */
export function duplicateIds(rows: DupeRow[]): string[] {
  const groups = new Map<string, DupeRow[]>();
  for (const r of rows) {
    if (r.sport === "descanso" || partOf(r)) continue;
    const k = [r.date, r.slot, r.sport, plain(r.title)].join("|");
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.values()].filter((g) => g.length > 1).flatMap((g) =>
    [...g].sort((a, b) => content(b) - content(a) || String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? ""))).slice(1).map((r) => r.id));
}
