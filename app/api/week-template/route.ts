import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCustomSports, saveWeekTemplate } from "@/lib/kvdata";
import { sanitizeTemplate } from "@/lib/sports";

/** Guarda la semana tipo (la usa el entrenador al planificar y la app al reconocer el hybrid). */
export async function POST(request: Request) {
  const t = sanitizeTemplate(await request.json().catch(() => null), await getCustomSports());
  if (!t) return NextResponse.json({ error: "Semana no válida" }, { status: 400 });
  await saveWeekTemplate(t);
  revalidatePath("/perfil");
  return NextResponse.json({ ok: true });
}
