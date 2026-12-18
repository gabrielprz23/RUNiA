import { NextResponse } from "next/server";
import { getBoard, saveBoard, getCatalog, Board } from "@/lib/kvdata";
import { canonicalizeParts } from "@/lib/exercises";
import { analyzeActivity } from "@/lib/coach/analyze";
import { sanitizeParts, runMeters } from "@/lib/board";

export const maxDuration = 300; // el análisis completo puede pasar del minuto

/** Guarda la pizarra editada (o escrita a mano) y, si se pide, vuelve a analizar. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  const id = Number(b?.id);
  if (!id) return NextResponse.json({ error: "Falta la actividad" }, { status: 400 });
  const partes = canonicalizeParts(sanitizeParts(b?.partes), await getCatalog());
  if (!partes.length) return NextResponse.json({ error: "Añade al menos un ejercicio" }, { status: 400 });
  const prev = await getBoard(id);
  const newThumb = typeof b?.thumb === "string" && b.thumb.startsWith("data:image/") ? b.thumb.slice(0, 200_000) : null;
  const board: Board = {
    partes,
    formato: partes.map((p) => p.nombre).filter(Boolean).join(" + ") || "Entreno",
    bloques: [],
    carrera_total_m: runMeters(partes),
    notas: String(b?.notas ?? "").trim().slice(0, 500) || null,
    tiempo_total: newThumb ? null : prev?.tiempo_total ?? null,
    thumb: newThumb ?? prev?.thumb ?? null,
    at: new Date().toISOString(),
  };
  await saveBoard(id, board);
  let analysisError: string | null = null;
  if (b?.reanalyze) {
    try { await analyzeActivity(id); } catch (e) { analysisError = (e as Error).message; }
  }
  return NextResponse.json({ ok: true, analysisError });
}
