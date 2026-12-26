import "server-only";
import { kvGet, kvSet } from "../db";
import { generateJson } from "../ai";
import { localDate } from "../dates";
import { getEvents } from "../kvdata";
import { yearFacts } from "./story";
import type { WAct } from "./types";

type Saved = { text: string; day: string; n: number; races?: number };
const key = (y: string) => `wrapped_text:${y}`;

export const coachLine = async (year: string) => (await kvGet<Saved>(key(year)).catch(() => null))?.text ?? null;

/** La frase del entrenador para cerrar el año. Se rehace como mucho una vez al día y solo si ha entrenado más (o si cambian sus carreras). */
export async function ensureCoachLine(year: string, acts: WAct[]): Promise<void> {
  const today = localDate(), old = await kvGet<Saved>(key(year)).catch(() => null);
  const races = acts.filter((a) => a.race).length;
  if (old && old.races === races && (old.day === today || old.n === acts.length)) return;
  const f = yearFacts(acts, year);
  const next = (await getEvents()).filter((e) => e.date > today && e.date > `${year}-12-31`).sort((a, b) => a.date.localeCompare(b.date))[0];
  const r = await generateJson<{ frase?: string }>({
    system: `Eres el entrenador personal de un corredor popular. Escribes la última frase de su resumen del año ${year}, que él verá en grande en su móvil. Le hablas de tú, en español de España, cercano y directo, con el orgullo de quien ha visto el trabajo. Usa SOLO los datos que te doy, sin inventar nada: ni lesiones, ni motivos, ni lugares, ni sensaciones. Elige lo más importante del año (no hagas una lista) y termina mirando al año siguiente. Entre 25 y 40 palabras, frases cortas. Sin emojis, sin exclamaciones de más, sin tópicos ni frases de autoayuda. Responde en JSON: {"frase": "..."}`,
    messages: [{ role: "user", content: `Título de su año: ${f.titulo.replace("\n", " ")}\nDatos de ${year}:\n- ${f.datos.join("\n- ")}${next ? `\nPróxima carrera ya apuntada: ${next.name} (${next.date})` : ""}` }],
    maxTokens: 2000, slow: true,
  });
  const text = String(r?.frase ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 40 || text.length > 330) return;
  await kvSet(key(year), { text, day: today, n: acts.length, races } satisfies Saved);
}
