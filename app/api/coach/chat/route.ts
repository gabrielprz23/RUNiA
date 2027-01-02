import { NextResponse } from "next/server";
import { isRealFile, safeThumb } from "@/lib/files";
import type { ChatAttachment } from "@/lib/coach/chat";
import { retryChat, sendToCoach, watchChat } from "@/lib/coach/chat-task";

export const maxDuration = 300; // la respuesta se escribe en segundo plano

/** ¿Sigue escribiendo? */
export async function GET() {
  const t = await watchChat();
  return NextResponse.json({ estado: t?.estado ?? null }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  if (body?.reintentar) { await retryChat(); return NextResponse.json({ ok: true }, { status: 202 }); }
  const text = String(body?.message || "").trim().slice(0, 4000);
  if (!text) return NextResponse.json({ error: "Mensaje vacío" }, { status: 400 });
  const a = body?.attachment;
  let attachment: ChatAttachment | null = null;
  if (a && typeof a.base64 === "string" && isRealFile(a.mimeType, a.base64)) {
    attachment = {
      name: String(a.name || "adjunto").slice(0, 80),
      mimeType: a.mimeType,
      base64: a.base64,
      thumb: safeThumb(a.thumb, 80_000),
    };
  } else if (a) return NextResponse.json({ error: "Ese archivo no es una foto ni un PDF" }, { status: 400 });
  try {
    const editId = Number(body?.editId) || undefined;
    return NextResponse.json(await sendToCoach(text, editId ? null : attachment, editId, body?.consulta === true), { status: 202 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
