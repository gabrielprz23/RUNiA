"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { localDate, weekStart } from "@/lib/dates";
import { kvSet } from "@/lib/db";
import { cleanHistory } from "@/lib/stats";
import { getShoes, saveCheckin, saveShoes, getAthlete, saveAthlete, getEvents, saveEvents, RaceEvent, getCustomExercises, saveCustomExercises, getCustomSports, getSportOverrides, saveSportOverrides, setPause } from "@/lib/kvdata";
import { norm, sanitizeExercise } from "@/lib/exercises";
import { isKnownSport } from "@/lib/sports";
import { rawTypeKey } from "@/lib/activity-map";
import { syncPlanToIntervals } from "@/lib/intervals";
import { geocode } from "@/lib/weather";
import { cleanUses } from "@/lib/shoe-types";
import { MATERIALS } from "@/lib/strength";
import { after } from "next/server";
import { reviewEvent } from "@/lib/coach/event-review";

export async function updateEffort(formData: FormData) {
  const id = Number(formData.get("id"));
  const rpe = Number(formData.get("rpe"));
  const feel = String(formData.get("feel") || "") || null;
  const note = String(formData.get("note") || "").trim() || null;
  await db().from("activities").update({ rpe: rpe >= 1 && rpe <= 10 ? rpe : null, feel, user_note: note }).eq("id", id);
  revalidatePath(`/actividades/${id}`);
}

export async function setSport(formData: FormData) {
  const id = Number(formData.get("id"));
  const sport = String(formData.get("sport"));
  if (sport === "descanso" || !isKnownSport(sport, await getCustomSports())) return;
  const { data: act } = await db().from("activities").select("raw").eq("id", id).maybeSingle();
  await db().from("activities").update({ sport }).eq("id", id);
  // Recordar la elección para ese tipo de Garmin (menos en carreras: el hybrid se decide por el plan)
  const tk = (rawTypeKey(act?.raw) ?? "").toLowerCase();
  if (tk && !tk.includes("run")) {
    const o = await getSportOverrides();
    if (o[tk] !== sport) await saveSportOverrides({ ...o, [tk]: sport });
  }
  revalidatePath(`/actividades/${id}`);
  revalidatePath("/");
}

export async function setPlanStatus(formData: FormData) {
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  if (!["planned", "done", "skipped"].includes(status)) return;
  await db().from("planned_workouts").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  await syncPlanToIntervals().catch(() => null);
  revalidatePath("/plan");
  revalidatePath("/");
}

export async function saveAthleteData(formData: FormData) {
  const str = (k: string) => String(formData.get(k) || "").trim() || null;
  const num = (k: string) => { const v = Number(String(formData.get(k) || "").replace(",", ".")); return Number.isFinite(v) && v > 0 ? v : null; };
  await db().from("profile").update({ name: str("name"), updated_at: new Date().toISOString() }).eq("id", 1);
  const prev = await getAthlete();
  const homeName = str("home");
  let home = prev.home ?? null;
  if (!homeName) home = null;
  else if (homeName.toLowerCase() !== (prev.home?.name ?? "").toLowerCase()) home = (await geocode(homeName)) ?? prev.home ?? null;
  // La FC máx. solo se edita a mano si Garmin no la da
  await saveAthlete({ ...prev, home, birth_date: str("birth_date"), sex: str("sex"), weight_kg: num("weight_kg"), height_cm: num("height_cm"), max_hr: formData.has("max_hr") ? num("max_hr") : prev.max_hr });
  revalidatePath("/", "layout");
}

export async function saveCoachKnowledge(formData: FormData) {
  const val = (k: string) => String(formData.get(k) || "").trim() || null;
  await db().from("profile").update({ goals: val("goals"), about: val("about"), coach_notes: val("coach_notes"), updated_at: new Date().toISOString() }).eq("id", 1);
  revalidatePath("/", "layout");
}

export async function addEvent(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const date = String(formData.get("date") || "");
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const pr = String(formData.get("priority") || "A");
  const ev: RaceEvent = {
    id: `e${Date.now().toString(36)}`,
    name,
    date,
    distance: String(formData.get("distance") || "Otra"),
    goal: String(formData.get("goal") || "").trim() || null,
    priority: (["A", "B", "C"].includes(pr) ? pr : "A") as RaceEvent["priority"],
    ...eventExtras(formData),
  };
  await saveEvents([...(await getEvents()), ev], localDate());
  revalidatePath("/", "layout");
  // El entrenador la valora en segundo plano (le llega al chat y al móvil)
  after(() => reviewEvent(ev, "nuevo").catch((e) => console.error("valorar carrera", e)));
}

function eventExtras(formData: FormData): Pick<RaceEvent, "place" | "start"> {
  const place = String(formData.get("place") || "").trim().slice(0, 60) || null;
  const start = String(formData.get("start") || "").trim();
  return { place, start: /^\d{2}:\d{2}$/.test(start) ? start : null };
}

/** Lugar y hora de salida de un evento ya apuntado (para la previsión y el mensaje de la víspera). */
export async function updateEventDetails(formData: FormData) {
  const id = String(formData.get("id"));
  const goal = String(formData.get("goal") || "").trim() || null;
  const events = (await getEvents()).map((e) => (e.id === id ? { ...e, goal, ...eventExtras(formData) } : e));
  await saveEvents(events, localDate());
  revalidatePath("/", "layout");
}

export async function deleteEvent(formData: FormData) {
  const id = String(formData.get("id"));
  await saveEvents((await getEvents()).filter((e) => e.id !== id), localDate());
  revalidatePath("/", "layout");
}

export async function checkin(formData: FormData) {
  const piernas = Number(formData.get("piernas"));
  const animo = Number(formData.get("animo"));
  if (!(piernas >= 1 && piernas <= 5 && animo >= 1 && animo <= 5)) return;
  await saveCheckin(localDate(), { piernas, animo, at: new Date().toISOString() });
  revalidatePath("/");
  revalidatePath("/recuperacion");
}

export async function assignShoe(formData: FormData) {
  const id = String(formData.get("id"));
  const shoe = String(formData.get("shoe") || "");
  const d = await getShoes();
  if (shoe) d.assign[id] = shoe;
  else delete d.assign[id];
  await saveShoes(d);
  revalidatePath(`/actividades/${id}`);
  revalidatePath("/perfil");
}

export async function addShoe(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  if (!name) return;
  const d = await getShoes();
  d.shoes.push({
    id: `s${Date.now().toString(36)}`,
    name,
    uso: "",
    usos: cleanUses(formData.getAll("usos")),
    start_km: Math.max(0, Number(formData.get("start_km")) || 0),
    since: String(formData.get("since") || "") || localDate(),
  });
  await saveShoes(d);
  revalidatePath("/perfil");
}

export async function updateShoes(formData: FormData) {
  const d = await getShoes();
  for (const s of d.shoes) s.retired = formData.get(`retired_${s.id}`) === "on";
  for (const sport of ["running", "hybrid", "crossfit"]) {
    const v = String(formData.get(`default_${sport}`) || "");
    if (v) d.defaults[sport] = v;
    else delete d.defaults[sport];
  }
  await saveShoes(d);
  revalidatePath("/perfil");
}

/** Importar el historial de Strava (archivo .json preparado a partir de la exportación). */
export async function importHistory(formData: FormData) {
  const file = formData.get("file");
  if (!file || typeof file === "string" || file.size > 2_000_000) return;
  let raw: unknown;
  try { raw = JSON.parse(await file.text()); } catch { return; }
  const h = cleanHistory(raw);
  if (!h || !h.activities.length) return;
  await kvSet("history_import", h);
  revalidatePath("/perfil/estadisticas");
}

/** Para qué se usan unas zapatillas (una o varias cosas). */
export async function setShoeUses(formData: FormData) {
  const id = String(formData.get("id") || "");
  const d = await getShoes();
  const s = d.shoes.find((x) => x.id === id);
  if (!s) return;
  s.usos = cleanUses(formData.getAll("usos"));
  s.tipo = undefined;
  await saveShoes(d);
  revalidatePath("/perfil");
}

/** Retirar o recuperar unas zapatillas. */
export async function toggleShoeRetired(formData: FormData) {
  const id = String(formData.get("id") || "");
  const d = await getShoes();
  const s = d.shoes.find((x) => x.id === id);
  if (!s) return;
  s.retired = !s.retired;
  s.retired_at = s.retired ? localDate() : undefined;
  if (s.retired) for (const k of Object.keys(d.defaults)) if (d.defaults[k] === id) delete d.defaults[k];
  await saveShoes(d);
  revalidatePath("/perfil");
}

/** Zapatillas por defecto de cada deporte. */
export async function setShoeDefaults(formData: FormData) {
  const d = await getShoes();
  for (const [k, v] of formData.entries()) {
    if (!k.startsWith("default_")) continue;
    const sport = k.slice(8);
    if (String(v)) d.defaults[sport] = String(v);
    else delete d.defaults[sport];
  }
  await saveShoes(d);
  revalidatePath("/perfil");
}

/** Añadir un ejercicio a la lista (lo usa la IA al leer las pizarras y el editor). */
export async function addExercise(formData: FormData) {
  const ex = sanitizeExercise({ corto: formData.get("corto"), nombre: formData.get("nombre"), unidad: formData.get("unidad"), peso: formData.get("peso") === "on" });
  if (!ex) return;
  const list = (await getCustomExercises()).filter((x) => norm(x.corto) !== norm(ex.corto));
  await saveCustomExercises([...list, ex].slice(-200));
  revalidatePath("/perfil");
}

export async function deleteExercise(formData: FormData) {
  const corto = String(formData.get("corto") ?? "");
  await saveCustomExercises((await getCustomExercises()).filter((x) => norm(x.corto) !== norm(corto)));
  revalidatePath("/perfil");
}

/** Fuerza y movilidad: sesiones por semana y material. */
export async function saveStrength(formData: FormData) {
  const n = String(formData.get("sesiones") || "auto");
  await kvSet("strength_prefs", {
    sesiones: ["0", "1", "2", "3"].includes(n) ? Number(n) : "auto",
    material: MATERIALS.map((m) => m.key).filter((k) => formData.getAll("material").includes(k)),
  });
  revalidatePath("/perfil");
}

/** Pausar un deporte hasta una fecha (vacaciones, box cerrado…). Sin fecha, se reanuda. */
export async function pauseSport(formData: FormData) {
  const sport = String(formData.get("sport") || "");
  const hasta = String(formData.get("hasta") || "");
  if (sport === "descanso" || !isKnownSport(sport, await getCustomSports())) return;
  await setPause(sport, localDate(), /^\d{4}-\d{2}-\d{2}$/.test(hasta) ? hasta : null);
  revalidatePath("/perfil");
}
