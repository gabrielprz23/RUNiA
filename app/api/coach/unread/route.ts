import { NextResponse } from "next/server";
import { db, kvGet, kvSet } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Mensajes del entrenador que aún no has leído (los que llegaron después de tu última visita al chat). */
export async function GET() {
  const readAt = await kvGet<string>("chat_read_at").catch(() => null);
  if (!readAt) {
    await kvSet("chat_read_at", new Date().toISOString()).catch(() => null);
    return NextResponse.json({ unread: 0 });
  }
  const { count } = await db().from("messages").select("id", { count: "exact", head: true }).eq("role", "coach").gt("created_at", readAt);
  return NextResponse.json({ unread: count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}

/** Marcar el chat como leído. */
export async function POST() {
  await kvSet("chat_read_at", new Date().toISOString());
  return NextResponse.json({ ok: true });
}
