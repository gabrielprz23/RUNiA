import { NextResponse } from "next/server";
import { getCustomExercises, saveCustomExercises } from "@/lib/kvdata";
import { norm, sanitizeExercise } from "@/lib/exercises";

/** Añade (o actualiza) un ejercicio propio al catálogo. */
export async function POST(request: Request) {
  const ex = sanitizeExercise(await request.json().catch(() => null));
  if (!ex) return NextResponse.json({ error: "Ponle al menos el nombre corto" }, { status: 400 });
  const list = (await getCustomExercises()).filter((x) => norm(x.corto) !== norm(ex.corto));
  if (list.length >= 200) return NextResponse.json({ error: "Demasiados ejercicios propios" }, { status: 400 });
  await saveCustomExercises([...list, ex]);
  return NextResponse.json({ ok: true, exercise: ex });
}

/** Quita un ejercicio propio. */
export async function DELETE(request: Request) {
  const corto = String((await request.json().catch(() => null))?.corto ?? "");
  await saveCustomExercises((await getCustomExercises()).filter((x) => norm(x.corto) !== norm(corto)));
  return NextResponse.json({ ok: true });
}
