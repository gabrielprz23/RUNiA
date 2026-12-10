import { NextResponse } from "next/server";
import { getEvents } from "@/lib/kvdata";
import { localDate } from "@/lib/dates";
import { raceEveMessage } from "@/lib/coach/race-eve";

export const maxDuration = 60;

// Vista previa del mensaje de la víspera del próximo evento (no lo guarda ni avisa).
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const events = await getEvents();
  const ev = id ? events.find((e) => e.id === id) : events.find((e) => e.date >= localDate());
  if (!ev) return NextResponse.json({ error: "No hay eventos" }, { status: 404 });
  try {
    const r = await raceEveMessage(ev, false);
    return new NextResponse(`${ev.name} (${ev.date})\n\nAVISO: ${r.aviso}\n\n${r.mensaje}`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
