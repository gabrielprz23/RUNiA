import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ageOn, getAthlete, getEvents, saveAthlete, saveEvents, type RaceEvent } from "@/lib/kvdata";
import { localDate } from "@/lib/dates";
import { geocode } from "@/lib/weather";
import { capabilitiesText, computeCapabilities } from "@/lib/capabilities";
import { markOnboarded } from "@/lib/onboarding";
import { reclassifyOthersOnce } from "@/lib/reclassify";
import { isOldCopy } from "@/lib/multi/moved";
import type { OnboardingData } from "@/lib/onboarding-data";

export const maxDuration = 60;

const t = (v: unknown, max = 600) => String(v ?? "").trim().slice(0, max);
const n = (v: unknown) => { const x = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(x) && x > 0 ? x : null; };

/** Bienvenida: guarda todo lo que ha contado y monta su "Sobre ti". */
export async function POST(request: Request) {
  const d = (await request.json().catch(() => null)) as OnboardingData | null;
  if (!d || !t(d.name)) return NextResponse.json({ error: "Falta tu nombre" }, { status: 400 });
  const today = localDate();

  // Datos del atleta
  const prev = await getAthlete();
  const home = t(d.home, 80) ? (await geocode(t(d.home, 80))) ?? prev.home ?? null : prev.home ?? null;
  const birth = /^\d{4}-\d{2}-\d{2}$/.test(d.birth_date) ? d.birth_date : null;
  await saveAthlete({ ...prev, birth_date: birth, sex: t(d.sex, 10) || null, weight_kg: n(d.weight_kg), height_cm: n(d.height_cm), home });

  // Su objetivo
  let goals = "";
  if (d.has_event && t(d.event?.name) && /^\d{4}-\d{2}-\d{2}$/.test(d.event?.date || "")) {
    const st = t(d.event.start, 5);
    const ev: RaceEvent = {
      id: crypto.randomUUID().slice(0, 8), name: t(d.event.name, 80), date: d.event.date, distance: t(d.event.distance, 40) || "Otra",
      goal: t(d.event.goal, 80) || null, priority: "A", place: t(d.event.place, 60) || null, start: /^\d{2}:\d{2}$/.test(st) ? st : null,
    };
    await saveEvents([...(await getEvents()).filter((e) => e.name !== ev.name || e.date !== ev.date), ev], today);
    goals = `- AHORA: ${ev.name} (${ev.distance}), ${ev.date}.${ev.goal ? ` Su objetivo: ${ev.goal}.` : ""}`;
  }
  if (t(d.general_goal)) goals = [goals, `- En general: ${t(d.general_goal)}`].filter(Boolean).join("\n");

  // "Sobre ti": lo que cuenta él + lo que dice Garmin
  await reclassifyOthersOnce(true).catch(() => 0);
  const caps = await computeCapabilities();
  const age = ageOn(birth, today);
  const marks = [["5K", d.marks?.k5], ["10K", d.marks?.k10], ["Media", d.marks?.half], ["Maratón", d.marks?.marathon]].filter(([, v]) => t(v)).map(([k, v]) => `${k} ${t(v, 60)}`);
  const lines = [
    `${t(d.name, 60)}${age != null ? `, ${age} años` : ""}${t(d.sex) ? ` (${t(d.sex).toLowerCase()})` : ""}${home ? `. Entrena en ${home.name}` : ""}.`,
    "",
    "EXPERIENCIA (lo que cuenta él)",
    t(d.years) && `- Lleva corriendo: ${t(d.years)}.`,
    t(d.plan_before) && `- Antes de esta app: ${t(d.plan_before)}.`,
    marks.length ? `- Sus marcas: ${marks.join(" · ")}.` : "- No ha dado marcas.",
    t(d.other_races) && `- Otras carreras o deporte que ha hecho: ${t(d.other_races)}`,
    "",
    "DISPONIBILIDAD Y MEDIOS",
    t(d.session_time) && `- Tiempo por sesión entre semana: ${t(d.session_time)}.`,
    `- Pista de atletismo: ${d.track ? "sí" : "no"}. Gimnasio: ${d.gym ? "sí" : "no"}.`,
    "",
    "SALUD",
    `- Lesiones o molestias: ${t(d.injuries) || "ninguna que haya contado"}.`,
    t(d.motivation) && `\nQUÉ LE MOTIVA Y QUÉ LE CUESTA\n- ${t(d.motivation)}`,
    "",
    capabilitiesText(caps),
  ].filter((x) => x !== "" ? !!x : true);
  const about = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

  const { error } = await db().from("profile").upsert({ id: 1, name: t(d.name, 60), about, goals: goals || null, updated_at: new Date().toISOString() }, isOldCopy() ? undefined : { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await markOnboarded();
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
