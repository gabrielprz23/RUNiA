import "server-only";
import { db, kvSet } from "../db";
import { addDays, localDate, weekStart } from "../dates";
import { isExtra } from "../race-day";
import { RUN_INSIDE } from "../sports";
import { generateJson } from "../ai";
import { COACH_SYSTEM, REVIEW_INSTRUCTIONS } from "./prompts";
import { buildContext } from "./context";
import { estimateRace } from "../race-estimate";
import { hybridFormat } from "../hybrid-race";
import { getEvents, pickNextEvent } from "../kvdata";

interface ReviewResponse {
  mensaje: string;
  notas_entrenador?: string | null;
  cumplimiento_pct: number | null;
  prediccion: { carrera: string; tiempo: string; rango: string; motivo: string } | null;
  objetivos?: string | null;
  novedades_historial?: string[] | null;
}

/** Lo planificado y lo hecho de la semana, contado (no lo cuenta la IA). */
async function weekFacts(end: string): Promise<{ text: string; pct: number | null }> {
  const start = weekStart(end);
  const [plans, acts] = await Promise.all([
    db().from("planned_workouts").select("date,sport,title,status,target,activity_id").gte("date", start).lte("date", end).neq("sport", "descanso").order("date"),
    db().from("activities").select("sport,distance_m,duration_s,local_date").gte("local_date", addDays(start, -7)).lte("local_date", end),
  ]);
  const ps = ((plans.data || []) as { date: string; sport: string; title: string; status: string; target: Record<string, unknown> | null; activity_id: number | null }[]).filter((p) => !isExtra(p));
  const as = (acts.data || []) as { sport: string; distance_m: number | null; duration_s: number | null; local_date: string }[];
  const key = ps.filter((p) => p.sport === "running" || RUN_INSIDE.has(p.sport)), ok = (p: { status: string; activity_id: number | null }) => p.status === "done" || !!p.activity_id;
  const pct = key.length ? Math.round((key.filter(ok).length / key.length) * 100) : null;
  const sum = (from: string, to: string, sport: string) => as.filter((a) => a.sport === sport && a.local_date >= from && a.local_date <= to).reduce((n, a) => n + Number(a.distance_m || 0), 0) / 1000;
  const run = sum(start, end, "running"), prev = sum(addDays(start, -7), addDays(start, -1), "running"), n1 = (x: number) => x.toFixed(1).replace(".", ",");
  const text = [
    "## CUMPLIMIENTO DE LA SEMANA (exacto)",
    `Semana del ${start} al ${end}. Running y hybrid: ${key.filter(ok).length} de ${key.length} sesiones${pct != null ? ` (${pct} %)` : ""}. En total, ${ps.filter(ok).length} de ${ps.length}.`,
    `Running: ${n1(run)} km (la semana anterior, ${n1(prev)} km). Actividades registradas: ${as.filter((a) => a.local_date >= start).length}.`,
    ps.filter((p) => !ok(p)).length ? `Sin hacer: ${ps.filter((p) => !ok(p)).map((p) => `${p.title} (${p.date})`).join("; ")}.` : "Todo lo planificado, hecho.",
  ].join("\n");
  return { text, pct };
}

/** end: el domingo que cierra la semana (si se hace con retraso, el lunes, sigue siendo el de ayer). */
export async function weeklyReview(end = localDate()): Promise<string> {
  const [ctx, facts] = await Promise.all([buildContext({ messages: 20 }), weekFacts(end)]);
  const late = end < localDate() ? `\n\nOJO: hoy ya es ${localDate()}; la semana que revisas es la que terminó el ${end}.` : "";
  const r = await generateJson<ReviewResponse>({
    system: COACH_SYSTEM,
    messages: [{ role: "user", content: `CONTEXTO:\n${ctx.text}\n\n${facts.text}${late}\n\n${REVIEW_INSTRUCTIONS}` }],
    maxTokens: 3000,
    thinking: "medium",
  });
  const mensaje = (r.mensaje || "").trim();
  if (!mensaje) throw new Error("La revisión ha llegado vacía"); // se reintenta
  if (mensaje) {
    await db().from("messages").insert({ role: "coach", kind: "weekly", content: mensaje, meta: { cumplimiento_pct: facts.pct } });
  }
  // En carreras de asfalto la estimación se calcula (lib/predict.ts); la de la IA solo vale para el resto (trail, HYROX…)
  const next = pickNextEvent(await getEvents(), localDate());
  const calculated = next ? await estimateRace(next).catch(() => null) : null;
  if (r.prediccion?.tiempo && !calculated && !(next && hybridFormat(next.distance, next.name))) await kvSet("prediction", { ...r.prediccion, at: new Date().toISOString() });
  // Cada domingo reordena y resume lo que sabe de ti (para que no crezca sin control)
  const notas = (r.notas_entrenador || "").trim();
  if (notas.length > 20 && notas.split("\n").filter((l) => l.trim().startsWith("-")).length >= 2) {
    const { data: p } = await db().from("profile").select("coach_notes").eq("id", 1).single();
    await kvSet(`coach_notes_backup:${new Date().toISOString().slice(0, 10)}`, p?.coach_notes ?? null);
    await db().from("profile").update({ coach_notes: notas }).eq("id", 1);
  }
  await updateKnowledge(r).catch(() => null);
  return mensaje;
}

/** Mantiene al día "Lo que sabe tu entrenador": objetivos cuando caducan y novedades en el historial. */
async function updateKnowledge(r: ReviewResponse): Promise<void> {
  const { data: p } = await db().from("profile").select("goals,about").eq("id", 1).single();
  const today = localDate();
  const patch: { goals?: string; about?: string } = {};
  const cambios: string[] = [];

  const goals = (r.objetivos || "").trim();
  if (goals.length > 30 && goals !== (p?.goals ?? "").trim()) {
    patch.goals = goals;
    cambios.push("objetivos");
  }

  const about = String(p?.about ?? "");
  const nuevos = (Array.isArray(r.novedades_historial) ? r.novedades_historial : [])
    .map((x) => String(x ?? "").trim().replace(/^-\s*/, ""))
    .filter((x) => x.length > 8 && !about.includes(x))
    .slice(0, 5);
  if (nuevos.length) {
    const head = "Novedades (las apunta tu entrenador):";
    const lines = nuevos.map((x) => `- ${x}`).join("\n");
    patch.about = about.includes(head) ? `${about.trimEnd()}\n${lines}` : `${about.trimEnd()}\n\n${head}\n${lines}`;
    cambios.push("historial");
  }

  if (!cambios.length) return;
  await kvSet(`profile_backup:${today}`, { goals: p?.goals ?? null, about: p?.about ?? null });
  await db().from("profile").update(patch).eq("id", 1);
  await kvSet("knowledge_updated", { at: new Date().toISOString(), cambios });
}
