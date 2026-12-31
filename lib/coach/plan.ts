import "server-only";
import { getCustomSports, getEvents, getShoes, pickNextEvent } from "../kvdata";
import { FAMILY_LABEL, WORKOUT_RULES, cleanTipo, trainingPhase, workoutById, workoutCatalogForPrompt } from "./workouts";
import { strengthPlanning } from "./strength-planning";
import { hybridFormat } from "../hybrid-race";
import { ensureSteps } from "./steps-fix";
import { partOf, separateRaceDays } from "../race-day";
import { duplicateIds } from "../plan-dupes";
import { cleanShoePick } from "../shoe-pick";
import { isKnownSport } from "../sports";
import { syncPlanToIntervals } from "../intervals";
import { db } from "../db";
import { generateJson } from "../ai";
import { COACH_SYSTEM, PLAN_INSTRUCTIONS } from "./prompts";
import { buildContext } from "./context";
import { addDays } from "../dates";

interface PlanResponse {
  resumen_semana: string;
  sesiones: {
    date: string;
    slot: string;
    sport: string;
    title: string;
    details?: string;
    why?: string;
    target?: Record<string, unknown>;
  }[];
}

const SLOTS = new Set(["unico", "manana", "tarde"]);

/** Fase del plan y sus sesiones de running de las últimas 6 semanas (para variar con sentido). */
async function runningPlanning(weekStartDate: string): Promise<string> {
  const [events, hist] = await Promise.all([
    getEvents(),
    db().from("planned_workouts").select("date,title,status,target").eq("sport", "running").gte("date", addDays(weekStartDate, -42)).lt("date", weekStartDate).order("date"),
  ]);
  const race = pickNextEvent(events, weekStartDate);
  const weeks = race ? Math.ceil((Date.parse(race.date) - Date.parse(weekStartDate)) / (7 * 864e5)) : null;
  const hybrid = race ? hybridFormat(race.distance, race.name) : null;
  const phase = trainingPhase(race?.priority === "A" ? weeks : null, !!hybrid);
  const rows = (hist.data || []) as { date: string; title: string; status: string; target: { tipo?: string } | null }[];
  const lines = rows.map((r) => {
    const w = workoutById(r.target?.tipo);
    const st = r.status === "done" ? "hecha" : r.status === "skipped" ? "NO la hizo" : "pendiente";
    return `${r.date} · ${w ? `[${w.id}] ${FAMILY_LABEL[w.familia]}` : "(sin tipo)"} · ${r.title} · ${st}`;
  });
  return [
    `## FASE DEL PLAN${race ? ` (${race.name}, ${race.distance}, prioridad ${race.priority}, el ${race.date}: faltan ${weeks} semanas)` : ""}`,
    phase.texto,
    "",
    "## HISTORIAL DE SUS SESIONES DE RUNNING (últimas 6 semanas)",
    lines.join("\n") || "(sin historial todavía)",
    "",
    "## BIBLIOTECA DE SESIONES DE RUNNING",
    workoutCatalogForPrompt(!!hybrid),
    "",
    WORKOUT_RULES,
  ].join("\n");
}

/** Genera (o regenera) la semana que empieza en weekStart (lunes). Respeta lo ya hecho. */
export async function generateWeek(weekStartDate: string, fromDate?: string): Promise<string> {
  const weekEnd = addDays(weekStartDate, 6);
  const [ctx, custom, shoes, running, strength] = await Promise.all([buildContext({ focusWeek: weekStartDate }), getCustomSports(), getShoes(), runningPlanning(weekStartDate), strengthPlanning(weekStartDate)]);

  const plan = await generateJson<PlanResponse>({
    system: COACH_SYSTEM,
    messages: [
      {
        role: "user",
        content: `CONTEXTO:\n${ctx.text}\n\nSEMANA A DISEÑAR: del ${weekStartDate} (lunes) al ${weekEnd} (domingo).${fromDate && fromDate > weekStartDate ? ` Acaba de empezar con la app: planifica SOLO desde el ${fromDate} (incluido); los días anteriores no los pongas. Si es su primera semana, empieza prudente y sin sesiones muy exigentes hasta ver cómo responde.` : ""}\n\n${running}\n\n${strength}\n\n${PLAN_INSTRUCTIONS}`,
      },
    ],
    maxTokens: 10000,
    thinking: "medium",
    slow: true,
  });

  const sessions = (plan.sesiones || []).filter(
    (s) => s.date >= (fromDate && fromDate > weekStartDate ? fromDate : weekStartDate) && s.date <= weekEnd && s.title && isKnownSport(s.sport, custom),
  );
  if (!sessions.length) throw new Error("El entrenador no ha devuelto sesiones válidas");

  // Borramos solo lo pendiente; lo ya hecho o saltado se queda
  await db().from("planned_workouts").delete().gte("date", weekStartDate).lte("date", weekEnd).eq("status", "planned");
  const { data: kept } = await db().from("planned_workouts").select("date,slot,target").gte("date", weekStartDate).lte("date", weekEnd);
  // Un hueco del día ya ocupado (el día de carrera caben sus tres partes)
  const taken = (r: { date: string; slot: string; target?: Record<string, unknown> | null }) => ((kept || []) as { date: string; slot: string; target: Record<string, unknown> | null }[]).some((k) => k.date === r.date && k.slot === r.slot && (!partOf(k) || !partOf(r) || partOf(k) === partOf(r)));

  const rows = separateRaceDays(sessions
    .map((s) => ({
      date: s.date,
      slot: SLOTS.has(s.slot) ? s.slot : "unico",
      sport: s.sport,
      title: s.title,
      details: s.details ?? null,
      why: s.why ?? null,
      target: cleanTipo(cleanShoePick(s.target, shoes, s.sport) ?? null, s.sport),
      status: "planned",
    })), await getEvents())
    .map((r) => ({ date: r.date, slot: r.slot, sport: r.sport, title: r.title, details: r.details ?? null, why: r.why ?? null, target: r.target ?? null, status: "planned" }))
    .filter((r) => !taken(r));
  const dupes = new Set(duplicateIds(rows.map((r, i) => ({ ...r, id: String(i) }))));
  if (dupes.size) rows.splice(0, rows.length, ...rows.filter((_, i) => !dupes.has(String(i))));
  // Los pasos que irán al reloj, revisados uno a uno antes de guardarlos
  await Promise.all(rows.map(async (r) => { r.target = (await ensureSteps(r)).target as typeof r.target; }));
  if (rows.length) {
    const { error } = await db().from("planned_workouts").insert(rows);
    if (error) throw new Error(error.message);
  }

  await syncPlanToIntervals().catch(() => null); // al reloj (si Intervals.icu está conectado)

  await db().from("messages").insert({
    role: "coach",
    kind: "plan",
    content: `Semana del ${weekStartDate} lista. ${plan.resumen_semana ?? ""}`.trim(),
    meta: { week: weekStartDate },
  });
  return plan.resumen_semana ?? "";
}
