import "server-only";
import { kvGet, kvSet } from "../db";
import { addDays, localDate } from "../dates";

// Molestias: solo cuentan las que él ha dicho y siguen abiertas. Se cierran cuando dice que ya está bien
// o solas a los 7 días sin volver a mencionarlas. Así el entrenador no arrastra una molestia vieja.

export interface Ailment { zona: string; detalle: string | null; desde: string; ultima: string; estado: "activa" | "resuelta"; /** seria: hinchazón, cojera, esguince, no puede correr… */ gravedad?: "leve" | "seria" | null; /** Lo que dice que puede hacer. */ correr?: "no" | "suave" | null }
/** Lo que devuelve la IA cuando el atleta habla de una molestia. */
export interface AilmentReport { zona?: string | null; estado?: string | null; detalle?: string | null; gravedad?: string | null; correr?: string | null }

const DAYS_OPEN = 7, DAYS_SERIOUS = 42; // una lesión de verdad no se cierra sola a la semana
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const same = (a: string, b: string) => { const x = norm(a), y = norm(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };

const SERIOUS = /esguin|rotur|fractur|fisura|desgarr|inflama|hincha|cojea|cojera|cojeo|no (puedo|puede) (correr|apoyar|andar|caminar|pisar)|reposo|muleta|vendaj|radiograf|resonancia/;
/** Seria si lo dijo el entrenador al apuntarla o, en las de antes, por lo que contó. */
export const isSerious = (a: Ailment) => a.gravedad === "seria" || (a.gravedad !== "leve" && SERIOUS.test(norm(`${a.zona} ${a.detalle ?? ""}`)));

/** Aplica un aviso a la lista (función pura, para poder probarla). */
export function applyReport(list: Ailment[], r: AilmentReport | null | undefined, today: string): Ailment[] {
  const zona = String(r?.zona ?? "").trim().slice(0, 60);
  const estado = norm(String(r?.estado ?? ""));
  if (!r || (!zona && estado !== "resuelta")) return list;
  if (estado === "resuelta") {
    // Sin zona ("ya no me duele nada"), se cierran todas
    return list.map((a) => (a.estado === "activa" && (!zona || same(a.zona, zona)) ? { ...a, estado: "resuelta", ultima: today } : a));
  }
  if (estado !== "activa") return list;
  const detalle = r.detalle ? String(r.detalle).trim().slice(0, 200) : null;
  const gravedad = norm(String(r.gravedad ?? "")) === "seria" ? ("seria" as const) : norm(String(r.gravedad ?? "")) === "leve" ? ("leve" as const) : null;
  const c = norm(String(r.correr ?? "")), correr = c === "no" ? ("no" as const) : c === "suave" ? ("suave" as const) : null;
  const i = list.findIndex((a) => a.estado === "activa" && same(a.zona, zona));
  if (i >= 0) return list.map((a, j) => (j === i ? { ...a, ultima: today, detalle: detalle ?? a.detalle, gravedad: gravedad ?? (isSerious(a) ? "seria" : a.gravedad ?? null), correr: correr ?? a.correr ?? null } : a));
  return [...list, { zona, detalle, desde: today, ultima: today, estado: "activa" as const, gravedad, correr }].slice(-20);
}

export const activeAilments = (list: Ailment[], today: string) => list.filter((a) => a.estado === "activa" && a.ultima >= addDays(today, -(isSerious(a) ? DAYS_SERIOUS : DAYS_OPEN)));
/** Las de brazo u hombro no impiden correr. */
export const stopsRunning = (a: Ailment) => !/hombro|codo|muneca|brazo|\bmano|dedos? de la mano|clavicula|biceps|triceps/.test(norm(`${a.zona}`));
/** La lesión seria abierta, si la hay (la última de la que habló). */
export const seriousAilment = (list: Ailment[], today: string) => activeAilments(list, today).filter(isSerious).sort((a, b) => b.ultima.localeCompare(a.ultima))[0] ?? null;

export const getAilments = async () => (await kvGet<Ailment[]>("ailments").catch(() => null)) ?? [];

export async function reportAilment(r: AilmentReport | null | undefined): Promise<void> {
  if (!r || typeof r !== "object") return;
  const list = await getAilments();
  const next = applyReport(list, r, localDate());
  if (next !== list) await kvSet("ailments", next);
}

/** Para el contexto del entrenador. */
export function ailmentsText(list: Ailment[], today: string): string {
  const open = activeAilments(list, today);
  if (!open.length) return "Ninguna. Está bien: entrena con normalidad. Cualquier molestia que leas en sus notas, en entrenos pasados o en la conversación ya está cerrada: no la menciones ni adaptes nada por ella.";
  const serious = open.some(isSerious);
  return open.map((a) => `- ${isSerious(a) ? "LESIÓN SERIA · " : ""}${a.zona}${a.detalle ? `: ${a.detalle}` : ""} (lo dijo el ${a.desde}${a.ultima !== a.desde ? `, habló de ella por última vez el ${a.ultima}` : ""}${a.correr === "no" ? "; dice que NO puede correr" : a.correr === "suave" ? "; dice que ya puede correr suave" : ""})`).join("\n") + (serious ? "\nCon una LESIÓN SERIA abierta se aplica el apartado LESIÓN SERIA de tus normas: manda sobre el plan." : "") + "\nCualquier otra que leas por ahí ya está cerrada.";
}
