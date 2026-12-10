import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCustomSports, saveCustomSports } from "@/lib/kvdata";
import { sanitizeCustomSport } from "@/lib/sports";
import { reclassifyOthersOnce } from "@/lib/reclassify";

/** Añade un deporte propio. */
export async function POST(request: Request) {
  const sp = sanitizeCustomSport(await request.json().catch(() => null));
  if (!sp) return NextResponse.json({ error: "Ponle un nombre que no sea uno de los deportes que ya hay" }, { status: 400 });
  const list = await getCustomSports();
  if (list.some((x) => x.label.toLowerCase() === sp.label.toLowerCase())) return NextResponse.json({ error: "Ya tienes un deporte con ese nombre" }, { status: 400 });
  if (list.length >= 30) return NextResponse.json({ error: "Demasiados deportes propios" }, { status: 400 });
  await saveCustomSports([...list, sp]);
  // Si ya tenías actividades de ese tipo guardadas como "Otro", pasan a este deporte
  if (sp.garmin.length) await reclassifyOthersOnce(true).catch(() => 0);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}

/** Quita un deporte propio (las actividades que ya lo tienen se quedan con su nombre). */
export async function DELETE(request: Request) {
  const label = String((await request.json().catch(() => null))?.label ?? "");
  await saveCustomSports((await getCustomSports()).filter((x) => x.label !== label));
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
