import "server-only";
import { db, kvGet, kvSet } from "../db";

const words = (s: string) => new Set(s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]+/g, " ").split(/\s+/).filter((w) => w.length > 3));
export function similarity(a: string, b: string): number {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

/**
 * Guarda lo aprendido de una actividad. Si esa actividad ya tenía nota, la sustituye en lugar de añadir otra.
 * Si la nota anterior ya se fusionó en la revisión del domingo, no vuelve a añadirla.
 */
export async function upsertLearned(activityId: number, date: string, text: string): Promise<void> {
  const key = `learned:${activityId}`;
  const prev = await kvGet<string>(key);
  const { data: p } = await db().from("profile").select("coach_notes").eq("id", 1).single();
  const notes = String(p?.coach_notes || "");
  const line = `- ${date}: ${text}`;
  let next: string | null = null;
  if (prev) {
    if (notes.includes(prev)) next = notes.replace(prev, line);
    // si no está, el domingo ya la resumió: no la repetimos
  } else {
    const lines = notes.split("\n");
    const dup = lines.findIndex((l) => l.startsWith(`- ${date}:`) && similarity(l, line) >= 0.5);
    if (dup >= 0) { lines[dup] = line; next = lines.join("\n"); }
    else if (!notes.includes(text)) next = [notes.trim(), line].filter(Boolean).join("\n");
  }
  if (next != null && next !== notes) await db().from("profile").update({ coach_notes: next }).eq("id", 1);
  await kvSet(key, line);
}

/** Al volver a analizar, si ya no hay nada que aprender, fuera la nota anterior (podía venir de un análisis equivocado). */
export async function forgetLearned(activityId: number): Promise<void> {
  const prev = await kvGet<string>(`learned:${activityId}`);
  if (!prev) return;
  const { data: p } = await db().from("profile").select("coach_notes").eq("id", 1).single();
  const notes = String(p?.coach_notes || "");
  if (notes.includes(prev)) await db().from("profile").update({ coach_notes: notes.replace(prev, "").replace(/\n{2,}/g, "\n").trim() }).eq("id", 1);
  await kvSet(`learned:${activityId}`, "");
}

/** Una sola vez: quita notas casi repetidas del mismo día (de los análisis repetidos durante las pruebas). */
export function dedupeNotes(notes: string): string {
  const lines = notes.split("\n");
  const keep: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const m = l.match(/^- (\d{4}-\d{2}-\d{2}):/);
    if (m && lines.slice(i + 1).some((o) => o.startsWith(`- ${m[1]}:`) && similarity(o, l) >= 0.4)) continue; // se queda la más reciente
    keep.push(l);
  }
  return keep.join("\n");
}

export async function dedupeNotesOnce(): Promise<boolean> {
  if (await kvGet<boolean>("notes_dedupe_v1")) return false;
  const { data: p } = await db().from("profile").select("coach_notes").eq("id", 1).single();
  const notes = String(p?.coach_notes || "");
  const clean = dedupeNotes(notes);
  if (clean !== notes) {
    await kvSet(`coach_notes_backup:dedupe`, notes);
    await db().from("profile").update({ coach_notes: clean }).eq("id", 1);
  }
  await kvSet("notes_dedupe_v1", true);
  return clean !== notes;
}
