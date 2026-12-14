import { NextResponse } from "next/server";
import { getEvents } from "@/lib/kvdata";
import { localDate } from "@/lib/dates";
import { reviewEvent } from "@/lib/coach/event-review";

export const maxDuration = 60;

// Pide al entrenador la valoración de una carrera ya apuntada (?id=…; sin id, la próxima). Va al chat.
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const events = (await getEvents()).filter((e) => e.date >= localDate()).sort((a, b) => a.date.localeCompare(b.date));
  const ev = id ? events.find((e) => e.id === id) : events[0];
  if (!ev) return NextResponse.json({ error: "No hay esa carrera" }, { status: 404 });
  try {
    await reviewEvent(ev, "nuevo");
    return NextResponse.json({ ok: true, carrera: ev.name });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
