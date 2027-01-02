import { NextResponse } from "next/server";
import { getBoard, saveBoard, getCatalog } from "@/lib/kvdata";
import { canonicalizeParts } from "@/lib/exercises";
import { boardFrom, clearTask, startAnalysis } from "@/lib/coach/tasks";
import { safeThumb } from "@/lib/files";
import { sanitizeParts } from "@/lib/board";

export const maxDuration = 300; // el análisis completo puede pasar del minuto

/** Guarda la pizarra editada (o escrita a mano) y, si se pide, vuelve a analizar. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  const id = Number(b?.id);
  if (!id) return NextResponse.json({ error: "Falta la actividad" }, { status: 400 });
  const partes = canonicalizeParts(sanitizeParts(b?.partes), await getCatalog());
  if (!partes.length) return NextResponse.json({ error: "Añade al menos un ejercicio" }, { status: 400 });
  const prev = await getBoard(id);
  const newThumb = safeThumb(b?.thumb, 200_000);
  const board = boardFrom(partes, String(b?.notas ?? "").trim().slice(0, 500) || null, newThumb ?? prev?.thumb ?? null, newThumb ? null : prev?.tiempo_total ?? null);
  await clearTask(id);
  await saveBoard(id, board);
  if (b?.reanalyze) await startAnalysis(id); // sigue en el servidor aunque se cierre la app
  return NextResponse.json({ ok: true });
}
