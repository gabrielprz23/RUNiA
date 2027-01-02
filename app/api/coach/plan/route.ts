import { NextResponse } from "next/server";
import { generateWeek } from "@/lib/coach/plan";
import { localDate, weekStart } from "@/lib/dates";
import { kvGet, kvSet } from "@/lib/db";
import { later } from "@/lib/user";

const KEY = "plan_tarea";
type PlanTask = { estado: "haciendo" | "hecho" | "error"; at: string; error?: string };

export const maxDuration = 300; // la semana completa puede pasar del minuto

/** Cómo va el plan que se está preparando en segundo plano. */
export async function GET() {
  const t = await kvGet<PlanTask>(KEY);
  const stuck = t?.estado === "haciendo" && Date.now() - Date.parse(t.at) > 6 * 60_000;
  return NextResponse.json(stuck ? { estado: "error", error: "Ha tardado demasiado. Prueba otra vez." } : { estado: t?.estado ?? null, error: t?.error }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const week = /^\d{4}-\d{2}-\d{2}$/.test(body?.week || "") ? weekStart(body.week) : weekStart(localDate());
  try {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(body?.from || "") ? body.from : undefined;
    // Desde la app: se contesta ya y se sigue en el servidor, aunque se cierre
    if (body?.fondo) {
      const t = await kvGet<PlanTask>(KEY), at = new Date().toISOString();
      if (t?.estado === "haciendo" && Date.now() - Date.parse(t.at) < 5 * 60_000) return NextResponse.json({ ok: true }, { status: 202 });
      await kvSet(KEY, { estado: "haciendo", at });
      await later(() => generateWeek(week, from).then(() => kvSet(KEY, { estado: "hecho", at }), (e) => kvSet(KEY, { estado: "error", at, error: (e as Error).message })));
      return NextResponse.json({ ok: true }, { status: 202 });
    }
    const resumen = await generateWeek(week, from);
    return NextResponse.json({ ok: true, resumen });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
