export const TZ = "Europe/Madrid";

/** YYYY-MM-DD en hora de Madrid */
export function localDate(d: Date | string = new Date()): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function localHour(d: Date | string): number {
  const date = typeof d === "string" ? new Date(d) : d;
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(date));
}

export function localTime(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("es-ES", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(date);
}

/** Suma días a una fecha YYYY-MM-DD */
export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** 0 = lunes ... 6 = domingo */
export function weekdayIndex(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export function weekStart(ymd: string): string {
  return addDays(ymd, -weekdayIndex(ymd));
}

export const DAY_NAMES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const DAY_SHORT = ["L", "M", "X", "J", "V", "S", "D"];
export const DAY_ABBR = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function longDate(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  const name = DAY_NAMES[weekdayIndex(ymd)];
  return `${name[0].toUpperCase()}${name.slice(1)}, ${d} de ${MONTHS[m - 1]}`;
}

export function shortDate(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  const name = DAY_NAMES[weekdayIndex(ymd)].slice(0, 3);
  return `${name[0].toUpperCase()}${name.slice(1)} ${d} ${MONTHS_SHORT[m - 1]}`;
}

export function dayMonth(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function greeting(d: Date = new Date()): string {
  const h = localHour(d);
  if (h < 6) return "Buenas\u00a0noches";
  if (h < 14) return "Buenos\u00a0días";
  if (h < 21) return "Buenas\u00a0tardes";
  return "Buenas\u00a0noches";
}
