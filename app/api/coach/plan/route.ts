import { NextResponse } from "next/server";
import { generateWeek } from "@/lib/coach/plan";
import { localDate, weekStart } from "@/lib/dates";

export const maxDuration = 300; // la semana completa puede pasar del minuto

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const week = /^\d{4}-\d{2}-\d{2}$/.test(body?.week || "") ? weekStart(body.week) : weekStart(localDate());
  try {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(body?.from || "") ? body.from : undefined;
    const resumen = await generateWeek(week, from);
    return NextResponse.json({ ok: true, resumen });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
