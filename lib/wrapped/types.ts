// Tu año en RUNiA: tipos compartidos entre servidor y navegador.

/** Una actividad del año, resumida. */
export interface WAct {
  id: number | null;            // id de Garmin (null = solo está en el historial importado)
  d: string;                    // fecha local
  h: number | null;             // hora local de inicio
  s: string;                    // deporte
  n: string | null;
  m: number; t: number; e: number;
  hr: number | null;
  steps: number | null;
  kcal: number | null;
  race?: string | null;         // nombre de la carrera, si lo fue
  o?: "app" | "garmin" | "hist"; // de dónde sale
  best?: Record<string, number>; // mejores tramos (s) por distancia: 1k, 5k, 10k, 21k, 42k
}

export type LatLon = [number, number];
/** Recorridos del año por actividad. x = intentos fallidos (9 = no tiene GPS), at = último intento, err = motivo. */
export type WRoutes = Record<string, { p?: LatLon[]; best?: Record<string, number>; x?: number; at?: number; err?: string }>;

export interface WState { v: number; at: string; acts: WAct[]; pending: number; total: number }

export type SportClass = "run" | "box" | "third" | "other";

/** Un paso de la animación del año. */
export interface ReplayEvent {
  a: number;                    // día del año (0-364)
  m: number;                    // mes
  k: SportClass;
  km: number; h: number; e: number;
  p?: [number, number][];       // recorrido ya colocado (px, centro en 0,0)
  race?: string; info?: string;
}

export type Slide =
  | { t: "cover"; name: string; year: string; line: string }
  | { t: "km"; km: string; title: string; line: string; bars: number }
  | { t: "climb"; m: string; peak: string; peakM: string; pct: number; line: string }
  | { t: "months"; title: string; line: string; months: { l: string; km: number }[]; marks: number[] }
  | { t: "route"; n: number; line: string; paths: [number, number][][] }
  | { t: "day"; title: string; line: string; days: number[]; top: number }
  | { t: "hours"; title: string; line: string; hours: number[]; top: number; empty: number | null }
  | { t: "sports"; title: string; cells: SportClass[]; legend: { k: SportClass; n: number; l: string }[] }
  | { t: "beats"; beats: string; steps: string; title: string; line: string }
  | { t: "pizzas"; n: number; line: string }
  | { t: "rematch"; title: string; a: { l: string; t: string }; b: { l: string; t: string }; diff: string; left: number; ratio: number; line: string }
  | { t: "races"; rows: { n: string; i: string; t: string }[] }
  | { t: "bests"; kicker: string; title: string; rows: { l: string; t: string; d: string }[]; line: string }
  | { t: "replay" }
  | { t: "title"; year: string; title: string; coach: string }
  | { t: "share" };

export interface Story {
  year: string;
  name: string;
  slides: Slide[];
  events: ReplayEvent[];
  card: { title: string; stats: { v: string; l: string }[] };
}
