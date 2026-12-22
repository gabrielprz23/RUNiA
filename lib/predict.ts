// Estimación del tiempo en carrera, calculada (no la inventa la IA). Tres fuentes, todas pasadas a la misma
// escala (VDOT, de Daniels y Gilbert) y mezcladas según lo fiables que son:
//   1) carreras o esfuerzos a tope recientes      → lo más fiable: es lo que ha corrido de verdad
//   2) entrenos sostenidos y exigentes            → ritmo frente a la FC a la que lo hizo
//   3) VO2máx que estima su reloj                 → en lo que se apoya la predicción de Garmin
// Las fuentes 2 y 3 se basan en el pulso y suelen salir optimistas, cada persona en su medida: se CALIBRAN
// comparando lo que decían sus entrenos antes de cada carrera con lo que corrió de verdad ese día.
// Después se corrige por volumen: sin kilómetros, en las distancias largas no se aguanta el ritmo que marca la forma.

export interface PredRun {
  date: string;
  distance_m: number;
  duration_s: number;
  avg_hr: number | null;
  /** Mejor tiempo sobre 5 km, 10 km y media dentro de la actividad (segundos). */
  best?: { m: number; t: number }[];
  /** Es una carrera que tenía apuntada en sus eventos. */
  race?: boolean;
  name?: string | null;
}

export interface PredSource { key: "carrera" | "entreno" | "reloj"; label: string; detail: string; vdot: number; seconds: number; weight: number }
export interface RacePrediction {
  meters: number;
  seconds: number;
  low: number;   // rango: el más rápido
  high: number;  // rango: el más lento
  vdot: number;
  sources: PredSource[];
  kmWeek: number;
  longestKm: number;
  /** Corrección personal de las fuentes basadas en el pulso (0,89 = corre un 11 % por debajo de lo que dice su pulso) y con cuántas carreras se ha calculado. */
  calibration: { factor: number; races: number };
  /** Cuánto se añade por falta de volumen para esa distancia (0,03 = 3 %). */
  volumePenalty: number;
}

/** Coste de oxígeno (ml/kg/min) de correr a v metros por minuto. */
const vo2At = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;
/** Qué fracción del VO2máx se puede sostener durante t minutos. */
const fraction = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);

/** VDOT que corresponde a correr esa distancia a tope en ese tiempo. */
export function vdotFrom(meters: number, seconds: number): number {
  const t = seconds / 60;
  return vo2At(meters / t) / fraction(t);
}

/** Tiempo (s) en una distancia con ese VDOT. */
export function timeFor(meters: number, vdot: number): number {
  let lo = meters / 8, hi = meters / 1; // entre 2:05/km y 16:40/km
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdotFrom(meters, mid) > vdot) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Metros de la carrera a partir de lo que pone en el evento. null si no es una carrera de asfalto estimable. */
export function raceMeters(distance: string | null | undefined, name = ""): number | null {
  const s = `${distance ?? ""}`.toLowerCase().replace(",", ".");
  if (/trail|hyrox|deka|h[ií]brid|cross|ultra|monta/.test(`${s} ${name.toLowerCase()}`)) return null;
  if (/media/.test(s)) return 21097.5;
  if (/marat/.test(s)) return 42195;
  const m = s.match(/([\d.]+)\s*(?:km|k)\b/);
  if (m) { const v = Number(m[1]) * 1000; return v >= 3000 && v <= 45000 ? v : null; }
  return null;
}

const daysApart = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** Lo que se pierde por correr pocos kilómetros para esa distancia. */
export function volumePenalty(meters: number, kmWeek: number, longestKm: number): number {
  const km = meters / 1000;
  if (km <= 6) return 0;
  // Volumen semanal y tirada larga con los que ya se aguanta bien esa distancia
  const need = km <= 12 ? { week: 25, long: 11, max: 0.03 } : km <= 25 ? { week: 38, long: 17, max: 0.07 } : { week: 60, long: 30, max: 0.14 };
  const lackWeek = Math.max(0, Math.min(1, 1 - kmWeek / need.week));
  const lackLong = Math.max(0, Math.min(1, 1 - longestKm / need.long));
  return need.max * (0.5 * lackWeek + 0.5 * lackLong);
}

/** Forma según sus entrenos exigentes de las 10 semanas anteriores a un día: ritmo frente a FC (74-88 % de la máxima). */
function pulseVdot(all: PredRun[], day: string, maxHr: number): { v: number; n: number } | null {
  const hard = all
    .filter((r) => !r.race && r.avg_hr && r.duration_s >= 1200 && r.distance_m >= 3500 && r.avg_hr / maxHr >= 0.74 && r.avg_hr / maxHr < 0.88 && daysApart(r.date, day) > 0 && daysApart(r.date, day) <= 70)
    // % de FC máx. → % de VO2máx (Swain): %FC = 0,64 · %VO2 + 37
    .map((r) => (vo2At(r.distance_m / (r.duration_s / 60)) / (((r.avg_hr as number) / maxHr) * 100 - 37)) * 64)
    .sort((x, y) => y - x)
    .slice(0, 7);
  return hard.length >= 2 ? { v: hard[Math.floor(hard.length / 2)], n: hard.length } : null;
}

const DEFAULT_CAL = 0.93; // sin carreras propias para calibrar

export function predictRace(input: { meters: number; today: string; runs: PredRun[]; maxHr: number | null; vo2max: number | null }): RacePrediction | null {
  const { meters, today, maxHr, vo2max } = input;
  const year = input.runs.filter((r) => r.distance_m > 1000 && r.duration_s > 300 && daysApart(r.date, today) >= 0 && daysApart(r.date, today) <= 400);
  const runs = year.filter((r) => daysApart(r.date, today) <= 120);
  const kmWeek = runs.filter((r) => daysApart(r.date, today) < 42).reduce((s, r) => s + r.distance_m, 0) / 1000 / 6;
  const longestKm = runs.filter((r) => daysApart(r.date, today) < 70).reduce((m, r) => Math.max(m, r.distance_m), 0) / 1000;

  // Calibración con sus carreras del último año
  const ratios = maxHr ? year.filter((r) => r.race && r.distance_m >= 4900).flatMap((r) => {
    const before = pulseVdot(year, r.date, maxHr);
    const q = before ? vdotFrom(r.distance_m, r.duration_s) / before.v : 0;
    return q > 0.7 && q < 1.15 ? [q] : [];
  }) : [];
  const calibration = { factor: (DEFAULT_CAL + 2 * ratios.reduce((x, y) => x + y, 0)) / (1 + 2 * ratios.length), races: ratios.length };

  const sources: Omit<PredSource, "seconds">[] = [];
  const fmtDay = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;

  // 1) Carreras y esfuerzos a tope: por estar apuntada como carrera o por la FC media (cuanto más largo, más baja)
  const topHr = (sec: number) => (sec < 2400 ? 0.88 : sec < 4500 ? 0.86 : 0.82);
  const efforts = runs.flatMap((r) => {
    const maximal = !!r.race || (!!maxHr && !!r.avg_hr && r.avg_hr / maxHr >= topHr(r.duration_s));
    if (!maximal) return [];
    const whole = { m: r.distance_m, t: r.duration_s };
    return [...(r.best ?? []), whole].filter((b) => b.m >= 2900).map((b) => ({ r, ...b, eff: vdotFrom(b.m, b.t) * (1 - Math.max(0, daysApart(r.date, today) - 42) * 0.0004) }));
  });
  const top = efforts.sort((a, b) => b.eff - a.eff)[0];
  if (top) {
    const age = daysApart(top.r.date, today);
    sources.push({
      key: "carrera", label: top.r.race ? "Tu mejor carrera reciente" : "Tu mejor esfuerzo reciente",
      detail: `${(top.m / 1000).toFixed(top.m % 1000 ? 1 : 0).replace(".", ",")} km en ${clockText(top.t)} (${fmtDay(top.r.date)})`,
      vdot: top.eff, weight: age <= 42 ? 5 : age <= 84 ? 3 : 2,
    });
  }

  // 2) Entrenos sostenidos exigentes, calibrados
  const pulse = maxHr ? pulseVdot(year, addDay(today), maxHr) : null;
  if (pulse) sources.push({ key: "entreno", label: "Tus entrenos exigentes", detail: `ritmo frente a pulso en ${pulse.n} sesiones de las últimas 10 semanas`, vdot: pulse.v * calibration.factor, weight: 2 });

  // 3) VO2máx del reloj, calibrado (también sale del pulso y el ritmo)
  if (vo2max && vo2max > 20) sources.push({ key: "reloj", label: "VO2máx de tu reloj", detail: `${String(Math.round(vo2max * 10) / 10).replace(".", ",")} ml/kg/min, ya corregido`, vdot: vo2max * calibration.factor, weight: 1 });
  if (!sources.length) return null;

  const w = sources.reduce((s, x) => s + x.weight, 0);
  let vdot = sources.reduce((s, x) => s + x.vdot * x.weight, 0) / w;
  // Nunca peor que lo que ya ha hecho (aunque fuera entrenando) en las últimas 10 semanas
  const shown = runs.filter((r) => daysApart(r.date, today) <= 70).flatMap((r) => [...(r.best ?? []), { m: r.distance_m, t: r.duration_s }]).filter((b) => b.m >= 4900).map((b) => vdotFrom(b.m, b.t));
  if (shown.length) vdot = Math.max(vdot, ...shown);

  // Si ya ha corrido a tope una distancia parecida, la falta de volumen ya está dentro de ese tiempo
  const pen = volumePenalty(meters, kmWeek, longestKm) * (top ? Math.max(0, 1 - top.r.distance_m / meters) : 1);
  const seconds = timeFor(meters, vdot) * (1 + pen);
  // El rango se abre si las fuentes no coinciden o si no hay ninguna carrera reciente
  const spread = Math.sqrt(sources.reduce((s, x) => s + x.weight * (x.vdot - vdot) ** 2, 0) / w) / vdot;
  const margin = Math.min(0.06, Math.max(top ? 0.018 : 0.035, spread));
  return {
    meters, seconds, low: seconds * (1 - margin), high: seconds * (1 + margin), vdot, kmWeek, longestKm, calibration, volumePenalty: pen,
    sources: sources.map((s) => ({ ...s, seconds: timeFor(meters, s.vdot) })),
  };
}

const addDay = (d: string) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);

export function clockText(s: number): string {
  const x = Math.round(s), h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), r = x % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
