// Usos de una zapatilla: ayudan al entrenador a elegir la adecuada para cada sesión. Una misma puede tener varios.
export interface ShoeUse { key: string; label: string; group: "Running" | "Otros deportes"; sports: string[] }

export const SHOE_USES: ShoeUse[] = [
  { key: "diario", label: "Rodaje", group: "Running", sports: ["running"] },
  { key: "ritmo", label: "Ritmo y series", group: "Running", sports: ["running"] },
  { key: "competicion", label: "Competición", group: "Running", sports: ["running"] },
  { key: "trail", label: "Trail", group: "Running", sports: ["running"] },
  { key: "hybrid", label: "Hybrid", group: "Otros deportes", sports: ["hybrid"] },
  { key: "crossfit", label: "CrossFit", group: "Otros deportes", sports: ["crossfit"] },
  { key: "fuerza", label: "Gimnasio", group: "Otros deportes", sports: ["fuerza"] },
  { key: "padel", label: "Pádel / tenis", group: "Otros deportes", sports: ["padel", "tenis"] },
  { key: "futbol", label: "Fútbol", group: "Otros deportes", sports: ["futbol"] },
  { key: "otra", label: "Otro", group: "Otros deportes", sports: [] },
];

interface ShoeLike { tipo?: string | null; usos?: string[] | null }

// Las que se apuntaron cuando solo se podía elegir un tipo
const LEGACY: Record<string, string[]> = { gym: ["hybrid", "crossfit", "fuerza"], mixta: ["diario", "hybrid", "crossfit", "fuerza"] };

/** Usos de una zapatilla (también de las antiguas, que tenían un solo tipo). Lista vacía = sin indicar. */
export function shoeUses(s: ShoeLike): string[] {
  if (s.usos?.length) return s.usos;
  if (!s.tipo) return [];
  return LEGACY[s.tipo] ?? [s.tipo];
}
export const cleanUses = (xs: unknown[]): string[] => SHOE_USES.map((u) => u.key).filter((k) => xs.includes(k));
export const shoeUsesLabel = (s: ShoeLike): string | null => shoeUses(s).map((k) => SHOE_USES.find((u) => u.key === k)?.label).filter(Boolean).join(" · ") || null;

/** Deportes en los que el entrenador recomienda zapatilla. */
export const SHOE_SPORTS = ["running", "hybrid", "crossfit", "fuerza"];

/** ¿Vale esta zapatilla para este deporte? Sin usos indicados, se fía del entrenador. */
export function shoeFits(s: ShoeLike, sport: string): boolean {
  const uses = shoeUses(s);
  if (!uses.length) return true;
  return uses.some((k) => SHOE_USES.find((u) => u.key === k)?.sports.includes(sport));
}

/** Orden en que se da por hecha una zapatilla para un deporte (menor = antes). null = no es para ese deporte. */
export function shoeRank(s: ShoeLike, sport: string): number | null {
  const uses = shoeUses(s);
  const mixed = !s.usos?.length && s.tipo === "mixta" ? 0.5 : 0; // las "mixtas" antiguas, después de las específicas
  if (sport === "running") {
    const i = ["diario", "ritmo", "trail"].findIndex((k) => uses.includes(k));
    return i < 0 ? null : i + mixed;
  }
  if (uses.includes(sport)) return mixed;
  // Sin ninguna específica, para hybrid y CrossFit se usan las de rodaje
  return (sport === "hybrid" || sport === "crossfit") && uses.includes("diario") ? 5 : null;
}
