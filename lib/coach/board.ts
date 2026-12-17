import "server-only";
import { generateJson } from "../ai";
import { boardInstructions } from "./prompts";
import { saveBoard, getCatalog, getAthlete, Board } from "../kvdata";
import { canonicalizeParts, catalogForPrompt } from "../exercises";
import { sanitizeParts, runMeters, BoardPart } from "../board";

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

/** Lee la foto de la pizarra con la IA y la guarda junto a la actividad (flujo antiguo). */
export async function readBoard(activityId: number, image: { mimeType: string; base64: string }, thumb: string | null): Promise<Board> {
  const [catalog, athlete] = await Promise.all([getCatalog(), getAthlete()]);
  const r = await generateJson<BoardResponse>({
    system: "Transcribes pizarras de entrenamiento funcional (hybrid, HYROX, CrossFit) con precisión. Español de España.",
    messages: [{ role: "user", content: boardInstructions(catalogForPrompt(catalog), athlete.sex) }],
    images: [image],
    maxTokens: 3000,
  });
  const partes = canonicalizeParts(sanitizeParts(r.partes), catalog);
  const board: Board = {
    partes,
    formato: partes.map((p) => p.nombre).filter(Boolean).join(" + ") || "Entreno",
    bloques: [],
    carrera_total_m: runMeters(partes),
    notas: r.notas || null,
    tiempo_total: null,
    thumb,
    at: new Date().toISOString(),
  };
  await saveBoard(activityId, board);
  return board;
}
