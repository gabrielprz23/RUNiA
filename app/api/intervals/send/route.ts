import { NextResponse } from "next/server";
import { sendWorkout } from "@/lib/intervals";

/** Manda una sesión del plan a Intervals.icu (que la pasa al calendario de Garmin). */
export async function POST(request: Request) {
  const id = String((await request.json().catch(() => null))?.id ?? "");
  if (!id) return NextResponse.json({ error: "Falta la sesión" }, { status: 400 });
  try {
    const info = await sendWorkout(id);
    return NextResponse.json({ ok: true, at: info.at });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
