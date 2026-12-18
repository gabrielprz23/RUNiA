import { NextResponse } from "next/server";
import { analyzeActivity } from "@/lib/coach/analyze";
import { db } from "@/lib/db";

export const maxDuration = 300; // el análisis completo puede pasar del minuto

export async function POST(request: Request) {
  const { id } = await request.json().catch(() => ({ id: null }));
  if (!id) return NextResponse.json({ error: "Falta la actividad" }, { status: 400 });
  try {
    // Si se acaba de analizar (p. ej. lo hizo la sincronización automática), no se repite
    const { data } = await db().from("activities").select("analysis,analyzed_at").eq("id", Number(id)).maybeSingle();
    if (data?.analysis && data.analyzed_at && Date.now() - Date.parse(data.analyzed_at) < 3 * 60_000) return NextResponse.json(data.analysis);
    return NextResponse.json(await analyzeActivity(Number(id)));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
