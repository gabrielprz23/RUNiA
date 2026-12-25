import { NextResponse } from "next/server";
import { transcribe } from "@/lib/coach/transcribe";

export const maxDuration = 60;

/** Un trozo de audio (WAV en el cuerpo de la petición) → texto. El audio no se guarda. */
export async function POST(request: Request) {
  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.length < 1000 || audio.length > 4_400_000 || audio.toString("latin1", 0, 4) !== "RIFF") {
    return NextResponse.json({ error: "El audio no es válido" }, { status: 400 });
  }
  try {
    return NextResponse.json({ text: await transcribe(audio.toString("base64")) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
