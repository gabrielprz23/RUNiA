import "server-only";
import { generateJson } from "../ai";
import { boardInstructions } from "./prompts";
import { getCatalog, getAthlete } from "../kvdata";
import { canonicalizeParts, catalogForPrompt } from "../exercises";
import { sanitizeParts, type BoardPart } from "../board";

interface BoardResponse { partes: BoardPart[]; notas: string | null }

/** Lee la foto de la pizarra con la IA, sin guardar nada (para que el atleta la revise antes). */
export async function readBoardParts(image: { mimeType: string; base64: string }): Promise<{ partes: BoardPart[]; notas: string | null }> {
  const [catalog, athlete] = await Promise.all([getCatalog(), getAthlete()]);
  const r = await generateJson<BoardResponse>({
    system: "Transcribes pizarras de entrenamiento funcional (hybrid, HYROX, CrossFit) con precisión. Español de España.",
    messages: [{ role: "user", content: boardInstructions(catalogForPrompt(catalog), athlete.sex) }],
    images: [image],
    maxTokens: 3000,
  });
  return { partes: canonicalizeParts(sanitizeParts(r.partes), catalog), notas: r.notas || null };
}
