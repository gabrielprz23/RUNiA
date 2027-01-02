import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isRealFile, safeThumb } from "@/lib/files";
import { clearTask, startBoard, watchTask } from "@/lib/coach/tasks";

export const maxDuration = 300; // lectura, margen de revisión y análisis, en segundo plano

const idOf = (request: Request) => Number(new URL(request.url).searchParams.get("id"));

/** Recibe la foto y contesta enseguida: el resto sigue en el servidor aunque se cierre la app. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  const m = String(body?.image || "").match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!id || !m) return NextResponse.json({ error: "Falta la foto" }, { status: 400 });
  if (m[2].length > 4_000_000) return NextResponse.json({ error: "La foto es demasiado grande" }, { status: 413 });
  if (!isRealFile(m[1], m[2])) return NextResponse.json({ error: "Ese archivo no es una foto" }, { status: 400 });
  try {
    const { data } = await db().from("activities").select("id").eq("id", id).maybeSingle();
    if (!data) return NextResponse.json({ error: "Actividad no encontrada" }, { status: 404 });
    await startBoard(id, { mimeType: m[1], base64: m[2] }, safeThumb(body?.thumb, 200_000));
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Cómo va el trabajo de esa actividad. */
export async function GET(request: Request) {
  const id = idOf(request);
  if (!id) return NextResponse.json({ error: "Falta la actividad" }, { status: 400 });
  return NextResponse.json({ tarea: await watchTask(id) }, { headers: { "Cache-Control": "no-store" } });
}

/** Descartar lo leído (o el aviso de error). */
export async function DELETE(request: Request) {
  const id = idOf(request);
  if (!id) return NextResponse.json({ error: "Falta la actividad" }, { status: 400 });
  await clearTask(id);
  return NextResponse.json({ ok: true });
}
