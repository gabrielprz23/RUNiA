import "server-only";
import { db, kvGet, kvSet } from "../db";
import { addDays, localDate } from "../dates";
import { generateJson } from "../ai";
import { COACH_SYSTEM, raceEveInstructions } from "./prompts";
import { buildContext } from "./context";
import { eventPlace, getEvents, RaceEvent } from "../kvdata";
import { eventWeather } from "../weather";
import { sendPush } from "../push";

interface RaceEveResponse { mensaje: string; aviso?: string | null }

/** Escribe el mensaje de la víspera para un evento. Con save=false solo lo devuelve (para verlo antes). */
export async function raceEveMessage(ev: RaceEvent, save = true): Promise<{ mensaje: string; aviso: string }> {
  const place = eventPlace(ev);
  const [ctx, weather] = await Promise.all([buildContext({ messages: 15 }), eventWeather(place, ev.date, ev.start ?? null)]);
  const r = await generateJson<RaceEveResponse>({
    system: COACH_SYSTEM,
    messages: [{ role: "user", content: `CONTEXTO:\n${ctx.text}\n\n${raceEveInstructions({ ...ev, place, start: ev.start ?? null }, weather)}` }],
    maxTokens: 4000,
    thinking: "medium",
  });
  const mensaje = (r.mensaje || "").trim();
  if (mensaje.length < 200) throw new Error("Mensaje de víspera demasiado corto");
  const aviso = (r.aviso || "").trim() || `Mañana es ${ev.name}. Te he escrito cómo llegas y el plan de carrera.`;
  if (save) {
    await db().from("messages").insert({ role: "coach", kind: "race_eve", content: mensaje, meta: { event_id: ev.id } });
    await sendPush(`RUNiA · Mañana: ${ev.name}`, aviso, "/entrenador");
  }
  return { mensaje, aviso };
}

/** Se llama en cada sincronización: la víspera de cada evento, a partir de las 16:00, una sola vez. */
export async function raceEveJob(now: Date, hour: number): Promise<string | null> {
  if (hour < 16) return null;
  const tomorrow = addDays(localDate(now), 1);
  const ev = (await getEvents()).find((e) => e.date === tomorrow);
  if (!ev) return null;
  const key = `race_eve:${ev.id}:${ev.date}`;
  const st = (await kvGet<{ done?: boolean; tries: number; last: string }>(key)) ?? { tries: 0, last: new Date(0).toISOString() };
  if (st.done || st.tries >= 8) return null;
  if (st.tries >= 2 && now.getTime() - Date.parse(st.last) < 3600_000) return null; // tras 2 fallos, uno cada hora
  await kvSet(key, { tries: st.tries + 1, last: now.toISOString() });
  try {
    await raceEveMessage(ev, true);
    await kvSet(key, { done: true, tries: st.tries + 1, last: now.toISOString() });
    return `víspera: ${ev.name}`;
  } catch (e) {
    return `víspera-error: ${(e as Error).message}`;
  }
}
