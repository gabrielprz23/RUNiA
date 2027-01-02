import "server-only";
import { db, kvGet, kvSet } from "../db";
import { later } from "../user";
import { sendPush } from "../push";
import { answerChat, saveUserMessage, type ChatAttachment } from "./chat";

/**
 * La respuesta del entrenador se escribe en el servidor: se puede salir del chat o bloquear el móvil.
 * Si al terminar no está delante, le llega un aviso. Si falla, la sincronización lo vuelve a intentar.
 */
export interface ChatTask { estado: "escribiendo" | "error"; at: string; id: number; nota: string; adjunto: boolean; consulta?: boolean; intentos: number; error?: string }
const KEY = "chat_tarea", FILE = "chat_adjunto", SEEN = "chat_visto", STALE = 5.5 * 60_000, MAX = 3;
const now = () => new Date().toISOString();

export const chatTask = () => kvGet<ChatTask>(KEY);
const clear = async () => { await db().from("kv").delete().in("key", [KEY, FILE]); };
const writing = (t: ChatTask | null) => t?.estado === "escribiendo" && Date.now() - Date.parse(t.at) < STALE;

/** La pantalla del chat pregunta cada poco: así se sabe si sigue delante. */
export async function watchChat(): Promise<ChatTask | null> {
  await kvSet(SEEN, Date.now()).catch(() => null);
  return chatTask();
}
const gone = async () => Date.now() - Number((await kvGet<number>(SEEN)) ?? 0) > 12_000;

export async function sendToCoach(text: string, attachment: ChatAttachment | null, editId?: number, consulta = false): Promise<{ id: number }> {
  if (writing(await chatTask())) throw new Error("Tu entrenador todavía está respondiendo al mensaje anterior.");
  const m = await saveUserMessage(text, attachment, editId);
  if (attachment) await kvSet(FILE, attachment);
  await kvSet(SEEN, Date.now());
  await launch({ id: m.id, nota: m.editNote, adjunto: !!attachment, consulta, intentos: 1 });
  return { id: m.id };
}
export async function retryChat(): Promise<void> {
  const t = await chatTask();
  if (!t || writing(t)) return;
  await kvSet(SEEN, Date.now());
  await launch({ id: t.id, nota: t.nota, adjunto: t.adjunto, consulta: t.consulta, intentos: 1 });
}
async function launch(t: Omit<ChatTask, "estado" | "at">) {
  const task: ChatTask = { ...t, estado: "escribiendo", at: now() };
  await kvSet(KEY, task);
  await later(() => run(task));
}
async function run(t: ChatTask) {
  try {
    const { reply } = await answerChat(t.id, t.nota, t.adjunto ? await kvGet<ChatAttachment>(FILE) : null, t.consulta);
    await clear();
    if (await gone()) await sendPush("Tu entrenador", reply.replace(/\*\*/g, ""), "/entrenador").catch(() => 0);
  } catch (e) {
    console.error("[chat]", (e as Error).message);
    await kvSet(KEY, { ...t, estado: "error", at: now(), error: (e as Error).message.replace(/ \([^()]*·[^()]*\)$/, "") });
  }
}

/** En cada sincronización: una respuesta que se quedó a medias o falló. */
export async function resumeChat(): Promise<boolean> {
  const t = await chatTask();
  if (!t || writing(t)) return false;
  // Ya contestó y solo faltó recogerlo
  const { data: u } = await db().from("messages").select("created_at").eq("id", t.id).maybeSingle();
  const { count } = u ? await db().from("messages").select("id", { count: "exact", head: true }).eq("role", "coach").eq("kind", "chat").gt("created_at", u.created_at) : { count: 1 };
  if (count) { await clear(); return false; }
  if (t.intentos >= MAX) { if (t.estado !== "error") await kvSet(KEY, { ...t, estado: "error", at: now(), error: "No he podido responder. Prueba otra vez." }); return false; }
  const task: ChatTask = { ...t, estado: "escribiendo", at: now(), intentos: t.intentos + 1, error: undefined };
  await kvSet(KEY, task);
  await run(task);
  return true;
}
