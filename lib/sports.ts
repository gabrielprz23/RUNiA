// Catálogo de deportes. Sin dependencias de servidor (se usa también en el navegador).
// Los deportes propios se guardan con la clave "c:<Nombre>", así el nombre sale de la propia clave.

export type Intensity = "dura" | "media" | "suave";
export type SportIcon = "run" | "hybrid" | "padel" | "ball" | "bike" | "swim" | "strength" | "walk" | "racket" | "rest" | "other";

export interface SportDef {
  key: string;
  label: string;
  color: string;          // color CSS
  intensity: Intensity;   // para planificar: cuánta carga suele suponer
  icon: SportIcon;
  garmin: string[];       // trozos del tipo de actividad de Garmin que lo identifican
  custom?: boolean;
}

export const BASE_SPORTS: SportDef[] = [
  { key: "running", label: "Running", color: "var(--run)", intensity: "media", icon: "run", garmin: ["run"] },
  { key: "hybrid", label: "Hybrid", color: "var(--hybrid)", intensity: "dura", icon: "hybrid", garmin: [] },
  { key: "crossfit", label: "CrossFit", color: "var(--crossfit)", intensity: "dura", icon: "hybrid", garmin: ["crossfit", "hiit"] },
  { key: "padel", label: "Pádel", color: "var(--padel)", intensity: "media", icon: "padel", garmin: ["padel", "paddle", "racket", "tennis"] }, // su pádel puede grabarse como tenis/raqueta
  { key: "futbol", label: "Fútbol", color: "#3E9A4A", intensity: "dura", icon: "ball", garmin: ["soccer", "futsal", "football"] },
  { key: "ciclismo", label: "Ciclismo", color: "#C99A06", intensity: "media", icon: "bike", garmin: ["cycling", "biking", "ride", "bmx"] },
  { key: "natacion", label: "Natación", color: "#1C9BD6", intensity: "media", icon: "swim", garmin: ["swim"] },
  { key: "fuerza", label: "Fuerza / Gimnasio", color: "#B5477A", intensity: "media", icon: "strength", garmin: ["strength", "cardio"] },
  { key: "caminar", label: "Caminar / Senderismo", color: "#8C7656", intensity: "suave", icon: "walk", garmin: ["walk", "hiking"] },
  { key: "tenis", label: "Tenis", color: "#7FA01C", intensity: "media", icon: "racket", garmin: ["pickleball"] },
  { key: "other", label: "Otro", color: "var(--rest)", intensity: "suave", icon: "other", garmin: [] },
];

export const REST: SportDef = { key: "descanso", label: "Descanso", color: "var(--rest)", intensity: "suave", icon: "rest", garmin: [] };

/** Tipos de Garmin que se pueden elegir al crear un deporte propio. */
export const GARMIN_TYPES: { label: string; keys: string[] }[] = [
  { label: "Baloncesto", keys: ["basketball"] },
  { label: "Voleibol", keys: ["volleyball"] },
  { label: "Escalada", keys: ["climbing", "bouldering"] },
  { label: "Yoga / Pilates", keys: ["yoga", "pilates"] },
  { label: "Remo", keys: ["rowing"] },
  { label: "Elíptica", keys: ["elliptical"] },
  { label: "Boxeo / Artes marciales", keys: ["boxing", "martial"] },
  { label: "Esquí / Snowboard", keys: ["ski", "snowboard"] },
  { label: "Surf / Pádel surf", keys: ["surf", "stand_up_paddle"] },
  { label: "Patinaje", keys: ["skating"] },
  { label: "Rugby", keys: ["rugby"] },
  { label: "Balonmano", keys: ["handball"] },
  { label: "Golf", keys: ["golf"] },
  { label: "Baile", keys: ["dance"] },
  { label: "Fútbol", keys: ["soccer", "futsal", "football"] },
  { label: "Ciclismo", keys: ["cycling", "biking", "ride"] },
  { label: "Natación", keys: ["swim"] },
  { label: "Fuerza", keys: ["strength"] },
  { label: "Caminar", keys: ["walk", "hiking"] },
];

/** Colores para elegir al crear un deporte propio (se ven bien en claro y oscuro). */
export const SPORT_PALETTE = ["#3E9A4A", "#C99A06", "#1C9BD6", "#B5477A", "#7FA01C", "#D2553B", "#6D5BD0", "#1F9C8E", "#8C7656", "#C2410C"];

export interface CustomSport { label: string; color: string; intensity: Intensity; garmin: string[] }

export const customKey = (label: string) => `c:${label.trim()}`;
export const isCustomKey = (key: string) => key.startsWith("c:");
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Variable CSS con el color de un deporte propio (la pone el layout de la app). */
export const sportVar = (key: string) => `--sport-${slug(key.slice(2)) || "x"}`;

export function customToDef(c: CustomSport): SportDef {
  return { key: customKey(c.label), label: c.label.trim(), color: c.color, intensity: c.intensity, icon: "other", garmin: c.garmin, custom: true };
}

/** Todos los deportes: los de serie y los propios. */
export function sportCatalog(custom: CustomSport[] | null | undefined): SportDef[] {
  return [...BASE_SPORTS.filter((s) => s.key !== "other"), ...(custom ?? []).map(customToDef), BASE_SPORTS.find((s) => s.key === "other")!];
}

export function sportLabel(key: string | null | undefined): string {
  if (!key) return "Otro";
  if (/^descanso$/i.test(key.trim())) return "Descanso";
  if (isCustomKey(key)) return key.slice(2);
  return BASE_SPORTS.find((s) => s.key === key)?.label ?? key;
}

export function sportColor(key: string | null | undefined): string {
  if (!key) return "var(--rest)";
  if (isCustomKey(key)) return `var(${sportVar(key)}, var(--rest))`;
  return (key === "descanso" ? REST : BASE_SPORTS.find((s) => s.key === key))?.color ?? "var(--rest)";
}

export function sportIcon(key: string): SportIcon {
  if (key === "descanso") return "rest";
  return BASE_SPORTS.find((s) => s.key === key)?.icon ?? "other";
}

export function isKnownSport(key: string, custom: CustomSport[] | null | undefined): boolean {
  if (key === "descanso") return true;
  if (isCustomKey(key)) return (custom ?? []).some((c) => customKey(c.label) === key);
  return BASE_SPORTS.some((s) => s.key === key);
}

/** Deporte por el tipo de actividad de Garmin (sin contar el running, que se decide aparte). Primero los propios. */
export function sportFromGarmin(typeKey: string, custom: CustomSport[] | null | undefined): string | null {
  const k = typeKey.toLowerCase();
  for (const c of custom ?? []) if (c.garmin.some((g) => k.includes(g))) return customKey(c.label);
  for (const s of BASE_SPORTS) {
    if (s.key === "running" || s.key === "other") continue;
    if (s.garmin.some((g) => k.includes(g))) return s.key;
  }
  return null;
}

/** Sesiones que el reloj graba como carrera aunque sean de otro deporte (los tramos de carrera del hybrid). */
export const RUN_INSIDE = new Set(["hybrid", "crossfit"]);

// ---- Semana tipo ----
export type Slot = "unico" | "manana" | "tarde";
export interface TemplateSession { sport: string; slot: Slot; nota?: string }
export interface WeekTemplate { days: TemplateSession[][]; notas?: string } // days[0] = lunes

export const DEFAULT_WEEK: WeekTemplate = { days: [[], [], [], [], [], [], []] };

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const SLOT_TXT: Record<Slot, string> = { unico: "", manana: " (mañana)", tarde: " (tarde/noche)" };
const clean = (n?: string) => (n ?? "").trim().replace(/[.\s]+$/, "");

/** Texto de la semana tipo para el entrenador. */
export function weekTemplateText(t: WeekTemplate, custom: CustomSport[] | null | undefined): string {
  const cat = sportCatalog(custom);
  const lines = t.days.map((day, i) => {
    const s = day.filter((x) => x.sport !== "descanso");
    const restNote = clean(day.find((x) => x.sport === "descanso")?.nota);
    if (!s.length) return `- ${DAYS[i]}: descanso${restNote ? ` — ${restNote}` : ""}.`;
    return `- ${DAYS[i]}: ${s.map((x) => `${sportLabel(x.sport)}${SLOT_TXT[x.slot] ?? ""}${clean(x.nota) ? ` — ${clean(x.nota)}` : ""}`).join(" + ")}${restNote ? ` (${restNote})` : ""}.`;
  });
  const used = new Set(t.days.flat().map((x) => x.sport));
  const intens = cat.filter((s) => used.has(s.key) && s.key !== "running").map((s) => `${s.label}: ${s.intensity}`);
  return [...lines, intens.length ? `Carga de cada deporte (para planificar): ${intens.join(" · ")}.` : "", t.notas ? `Notas: ${t.notas}` : ""].filter(Boolean).join("\n");
}

export function sanitizeTemplate(input: unknown, custom: CustomSport[] | null | undefined): WeekTemplate | null {
  const o = (input ?? {}) as { days?: unknown; notas?: unknown };
  if (!Array.isArray(o.days) || o.days.length !== 7) return null;
  const days = o.days.map((d) =>
    (Array.isArray(d) ? d : [])
      .map((x) => x as TemplateSession)
      .filter((x) => x && typeof x.sport === "string" && isKnownSport(x.sport, custom))
      .slice(0, 3)
      .map((x) => ({ sport: x.sport, slot: (["unico", "manana", "tarde"] as Slot[]).includes(x.slot) ? x.slot : "unico", ...(x.nota && String(x.nota).trim() ? { nota: String(x.nota).trim().slice(0, 160) } : {}) })),
  );
  return { days, ...(typeof o.notas === "string" && o.notas.trim() ? { notas: o.notas.trim().slice(0, 600) } : {}) };
}

export function sanitizeCustomSport(input: unknown): CustomSport | null {
  const o = (input ?? {}) as Record<string, unknown>;
  const label = String(o.label ?? "").trim().replace(/\s+/g, " ").slice(0, 30);
  if (!label || label.includes(":")) return null;
  if (BASE_SPORTS.some((s) => s.label.toLowerCase() === label.toLowerCase())) return null;
  const color = typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : SPORT_PALETTE[0];
  const intensity = (["dura", "media", "suave"] as Intensity[]).includes(o.intensity as Intensity) ? (o.intensity as Intensity) : "media";
  const garmin = Array.isArray(o.garmin) ? o.garmin.map((g) => String(g).toLowerCase().trim()).filter((g) => /^[a-z_]{3,30}$/.test(g)).slice(0, 6) : [];
  return { label, color, intensity, garmin };
}
