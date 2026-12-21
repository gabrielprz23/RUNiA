import "server-only";
import { kvGet, kvSet } from "../db";
import { addDays, localDate } from "../dates";

// Molestias: solo cuentan las que él ha dicho y siguen abiertas. Se cierran cuando dice que ya está bien
// o solas a los 7 días sin volver a mencionarlas. Así el entrenador no arrastra una molestia vieja.

export interface Ailment { zona: string; detalle: string | null; desde: string; ultima: string; estado: "activa" | "resuelta" }
/** Lo que devuelve la IA cuando el atleta habla de una molestia. */
export interface AilmentReport { zona?: string | null; estado?: string | null; detalle?: string | null }

const DAYS_OPEN = 7;
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const same = (a: string, b: string) => { const x = norm(a), y = norm(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };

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
  const i = list.findIndex((a) => a.estado === "activa" && same(a.zona, zona));
  if (i >= 0) return list.map((a, j) => (j === i ? { ...a, ultima: today, detalle: detalle ?? a.detalle } : a));
  return [...list, { zona, detalle, desde: today, ultima: today, estado: "activa" as const }].slice(-20);
}

export const activeAilments = (list: Ailment[], today: string) => list.filter((a) => a.estado === "activa" && a.ultima >= addDays(today, -DAYS_OPEN));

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
  return open.map((a) => `- ${a.zona}${a.detalle ? `: ${a.detalle}` : ""} (lo dijo el ${a.desde}${a.ultima !== a.desde ? `, lo repitió el ${a.ultima}` : ""})`).join("\n") + "\nCualquier otra que leas por ahí ya está cerrada.";
}
