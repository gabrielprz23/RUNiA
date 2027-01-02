import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getTask, startAnalysis } from "@/lib/coach/tasks";

export const maxDuration = 300; // el análisis completo puede pasar del minuto

/** Pone en marcha el análisis y contesta enseguida: sigue en el servidor aunque se cierre la app. */
export async function POST(request: Request) {
  const id = Number((await request.json().catch(() => ({})))?.id);
  if (!id) return NextResponse.json({ error: "Falta la actividad" }, { status: 400 });
  try {
    // Si se acaba de analizar (p. ej. lo hizo la sincronización automática), no se repite
    const { data } = await db().from("activities").select("id,analysis,analyzed_at").eq("id", id).maybeSingle();
    if (!data) return NextResponse.json({ error: "Actividad no encontrada" }, { status: 404 });
    if (data.analysis && data.analyzed_at && Date.now() - Date.parse(data.analyzed_at) < 3 * 60_000) return NextResponse.json({ ok: true });
    const t = await getTask(id);
    if (!(t?.estado === "analizando" && Date.now() - Date.parse(t.at) < 5 * 60_000)) await startAnalysis(id);
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
