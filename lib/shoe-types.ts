// Tipos de zapatilla: ayudan al entrenador a elegir la adecuada para cada sesión.
export interface ShoeType { key: string; label: string; group: "Running" | "Otros deportes"; sports: string[] }

export const SHOE_TYPES: ShoeType[] = [
  { key: "diario", label: "Rodaje / diario (amortiguada)", group: "Running", sports: ["running"] },
  { key: "ritmo", label: "Ritmo y series (ligera)", group: "Running", sports: ["running"] },
  { key: "competicion", label: "Competición (con placa)", group: "Running", sports: ["running"] },
  { key: "trail", label: "Trail / montaña", group: "Running", sports: ["running"] },
  { key: "mixta", label: "Mixta (todo uso)", group: "Running", sports: ["running", "hybrid", "crossfit"] },
  { key: "gym", label: "Gimnasio / CrossFit / Hybrid", group: "Otros deportes", sports: ["hybrid", "crossfit", "fuerza"] },
  { key: "padel", label: "Pádel / tenis", group: "Otros deportes", sports: ["padel", "tenis"] },
  { key: "futbol", label: "Fútbol", group: "Otros deportes", sports: ["futbol"] },
  { key: "otra", label: "Otra", group: "Otros deportes", sports: [] },
];

export const shoeTypeLabel = (k?: string | null) => SHOE_TYPES.find((t) => t.key === k)?.label ?? null;

/** Deportes en los que el entrenador recomienda zapatilla. */
export const SHOE_SPORTS = ["running", "hybrid", "crossfit"];

/** ¿Vale esta zapatilla para este deporte? Sin tipo indicado, se fía del entrenador. */
export function shoeFits(tipo: string | undefined | null, sport: string): boolean {
  const t = SHOE_TYPES.find((x) => x.key === tipo);
  if (!t) return true;
  if (sport === "hybrid" || sport === "crossfit") return t.sports.includes(sport) || t.group === "Running";
  return t.sports.includes(sport);
}
