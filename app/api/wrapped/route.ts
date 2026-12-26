import { NextResponse } from "next/server";
import { buildWrapped, enoughForWrapped, wrappedSeason, wrappedState } from "@/lib/wrapped/build";

export const maxDuration = 300;

/** Progreso de la preparación. */
export async function GET() {
  const year = wrappedSeason(), s = year ? await wrappedState(year) : null;
  return NextResponse.json({ pending: s?.pending ?? null, total: s?.total ?? 0 });
}

/** Prepara el resumen del año (o sigue por donde iba). */
export async function POST() {
  const year = wrappedSeason();
  if (!year || !(await enoughForWrapped(year, await wrappedState(year)))) return NextResponse.json({ error: "Todavía no hay datos suficientes" }, { status: 400 });
  try {
    return NextResponse.json(await buildWrapped(year, 200_000));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
