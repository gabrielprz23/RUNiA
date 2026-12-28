import { NextResponse } from "next/server";
import { readBoard, readBoardParts } from "@/lib/coach/board";
import { isRealFile, safeThumb } from "@/lib/files";
import { analyzeActivity } from "@/lib/coach/analyze";

export const maxDuration = 300; // el análisis completo puede pasar del minuto

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  const data = String(body?.image || "");
  const m = data.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!id || !m) return NextResponse.json({ error: "Falta la foto" }, { status: 400 });
  if (!isRealFile(m[1], m[2])) return NextResponse.json({ error: "Ese archivo no es una foto" }, { status: 400 });
  if (m[2].length > 4_000_000) return NextResponse.json({ error: "La foto es demasiado grande" }, { status: 413 });
  try {
    // Modo revisión: solo lee la foto; se guarda (y se analiza) cuando el atleta le da a Guardar
    if (body?.preview) return NextResponse.json(await readBoardParts({ mimeType: m[1], base64: m[2] }));
    const board = await readBoard(id, { mimeType: m[1], base64: m[2] }, safeThumb(body?.thumb, 200_000));
    // Con la pizarra, el análisis del entrenador es mucho más completo
    await analyzeActivity(id).catch(() => null);
    return NextResponse.json(board);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
