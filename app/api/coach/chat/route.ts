import { NextResponse } from "next/server";
import { chatWithCoach, type ChatAttachment } from "@/lib/coach/chat";

export const maxDuration = 60;

const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const text = String(body?.message || "").trim().slice(0, 4000);
  if (!text) return NextResponse.json({ error: "Mensaje vacío" }, { status: 400 });
  const a = body?.attachment;
  let attachment: ChatAttachment | null = null;
  if (a && typeof a.base64 === "string" && OK_TYPES.includes(a.mimeType)) {
    attachment = {
      name: String(a.name || "adjunto").slice(0, 80),
      mimeType: a.mimeType,
      base64: a.base64,
      thumb: typeof a.thumb === "string" && a.thumb.startsWith("data:image/") && a.thumb.length < 80_000 ? a.thumb : null,
    };
  }
  try {
    const editId = Number(body?.editId) || undefined;
    return NextResponse.json(await chatWithCoach(text, editId ? null : attachment, editId));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
