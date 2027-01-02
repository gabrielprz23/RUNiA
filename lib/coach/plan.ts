import "server-only";
import { getCustomSports, getEvents, getShoes, pickNextEvent } from "../kvdata";
import { FAMILY_LABEL, WORKOUT_RULES, cleanTipo, trainingPhase, workoutById, workoutCatalogForPrompt } from "./workouts";
import { strengthPlanning } from "./strength-planning";
import { hybridFormat } from "../hybrid-race";
import { ensureSteps } from "./steps-fix";
import { isExtra, partOf, separateRaceDays } from "../race-day";
import { duplicateIds } from "../plan-dupes";
import { cleanShoePick } from "../shoe-pick";
import { isKnownSport } from "../sports";
import { syncPlanToIntervals } from "../intervals";
import { db, kvSet } from "../db";
import { generateJson } from "../ai";
import { COACH_SYSTEM, PLAN_INSTRUCTIONS } from "./prompts";
import { buildContext } from "./context";
import { addDays, dayMonth, daysBetween, localDate } from "../dates";
import { weekData } from "./plan-data";
import { checkWeek, fixWeek, isHard, sessionKm, type CheckRace } from "./plan-check";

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
  const past = events.filter((e) => e.date < weekStartDate && daysBetween(e.date, weekStartDate) <= 14).at(-1);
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
    past ? `Viene de correr «${past.name}» (${past.distance}) el ${past.date}, hace ${daysBetween(past.date, weekStartDate)} días del lunes que planificas.` : "",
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

/** La carrera, si la IA se ha olvidado de ponerla. */
const raceSession = (r: CheckRace) => ({
  date: r.date, slot: "unico", sport: r.sport, title: r.name, details: r.km ? `${String(Math.round(r.km * 10) / 10).replace(".", ",")} km.` : null,
  why: r.priority === "A" ? "Es tu carrera objetivo." : r.priority === "B" ? "Es la sesión importante de la semana." : "Sustituye a la sesión de calidad de la semana.",
  target: { ...(r.km ? { distancia_km: Math.round(r.km * 10) / 10 } : {}), pasos: [] } as Record<string, unknown>,
});

/** ¿Ya se preparó esa semana alguna vez? (Que tenga sesiones sueltas no cuenta: pueden ser de un cambio hablado en el chat.) */
export async function weekPlanned(weekStartDate: string): Promise<boolean> {
  const { count } = await db().from("messages").select("id", { count: "exact", head: true }).eq("kind", "plan").eq("meta->>week", weekStartDate);
  return !!count;
}

type Row = { date: string; slot: string; sport: string; title: string; details: string | null; why: string | null; target: Record<string, unknown> | null };
type Kept = Row & { id: string; status: string; activity_id: number | null };

/** Genera (o regenera) la semana que empieza en weekStart (lunes). Respeta lo ya hecho y nunca planifica días pasados. */
export async function generateWeek(weekStartDate: string, fromDate?: string): Promise<string> {
  const started = Date.now(), weekEnd = addDays(weekStartDate, 6), today = localDate();
  if (weekEnd < today) throw new Error("Esa semana ya ha pasado");
  const [ctx, custom, shoes, running, strength, data, before, existing, events] = await Promise.all([
    buildContext({ focusWeek: weekStartDate }), getCustomSports(), getShoes(), runningPlanning(weekStartDate), strengthPlanning(weekStartDate), weekData(weekStartDate, fromDate),
    weekPlanned(weekStartDate), db().from("planned_workouts").select("id,date,slot,sport,title,details,why,target,status,activity_id").gte("date", weekStartDate).lte("date", weekEnd).order("date"), getEvents(),
  ]);
  if (existing.error) throw new Error(existing.error.message);
  const { from } = data, rowsNow = (existing.data || []) as Kept[];
  // Se cambia solo lo pendiente de hoy en adelante. La primera vez, lo que ya hubiera acordado en el chat para esa semana se queda
  const open = rowsNow.filter((r) => r.status === "planned" && !r.activity_id && r.date >= from);
  const agreed = before ? [] : open.filter((r) => r.sport !== "descanso"), replaced = before ? open : open.filter((r) => r.sport === "descanso");
  const kept = rowsNow.filter((r) => !replaced.includes(r) && r.sport !== "descanso");

  const check = { ...data, doneKm: (data.doneKm ?? 0) };
  const clean = (list: PlanResponse["sesiones"] | undefined): Row[] => (Array.isArray(list) ? list : [])
    .filter((s) => s && /^\d{4}-\d{2}-\d{2}$/.test(String(s.date)) && s.date >= from && s.date <= weekEnd && s.title && isKnownSport(s.sport, custom))
    .map((s) => ({ date: s.date, slot: SLOTS.has(s.slot) ? s.slot : "unico", sport: s.sport, title: String(s.title), details: s.details ?? null, why: s.why ?? null, target: cleanTipo(cleanShoePick(s.target, shoes, s.sport) ?? null, s.sport) ?? null }));
  // Los pasos se arreglan antes de repasar (sin IA): un "20 min" que son 10 × 1 min falsearía los kilómetros
  const tidy = (rows: Row[]) => Promise.all(rows.map(async (r) => ({ ...r, target: (await ensureSteps(r, false)).target })));
  const keptAhead = kept.filter((r) => r.date >= from);
  const review = (rows: Row[]) => checkWeek({ ...check, sessions: [...rows, ...keptAhead.filter((k) => !rows.some((r) => r.date === k.date && r.sport === k.sport))] });

  const base = `CONTEXTO:\n${ctx.text}\n\nSEMANA A DISEÑAR: del ${weekStartDate} (lunes) al ${weekEnd} (domingo).${from > weekStartDate ? ` Planifica SOLO desde el ${from} (incluido): los días anteriores ya han pasado, no los pongas.` : ""}${fromDate && fromDate > weekStartDate ? " Acaba de empezar con la app: si es su primera semana, empieza prudente y sin sesiones muy exigentes hasta ver cómo responde." : ""}
## OBJETIVO DE LA SEMANA (calculado por la app con lo que ha hecho; cúmplelo)
${data.target?.text ?? ""}${from > weekStartDate && data.doneKm ? ` Ya lleva ${Math.round(data.doneKm)} km de running esta semana: cuentan en ese total.` : ""}
${data.paces ? "" : "Sin datos para calcular ritmos: usa esfuerzo percibido y no pongas ritmos por km.\n"}${kept.length ? `\n## YA ESTÁ EN ESA SEMANA (no lo repitas ni lo cambies: diseña el resto alrededor)\n${kept.map((k) => `- ${k.date} · ${k.sport} · ${k.title}${k.status === "done" ? " (hecho)" : k.status === "skipped" ? " (no lo hizo)" : agreed.includes(k) ? " (acordado con él)" : ""}`).join("\n")}\n` : ""}
${running}\n\n${strength}\n\n${PLAN_INSTRUCTIONS}`;
  const ask = (extra = "", budgetMs?: number) => generateJson<PlanResponse>({ system: COACH_SYSTEM, messages: [{ role: "user", content: base + extra }], maxTokens: 10000, thinking: "medium", slow: true, budgetMs });

  let plan = await ask(), rows = await tidy(clean(plan.sesiones)), problems = rows.length ? review(rows) : ["no has devuelto ninguna sesión válida"];
  const left = () => 230_000 - (Date.now() - started);
  if (problems.length && left() > 70_000) {
    // Segunda pasada: con la lista exacta de lo que no cuadra
    const again = await ask(`\n\n## REPASO DE TU PRIMERA VERSIÓN\nPropusiste: ${JSON.stringify(rows.map((r) => ({ date: r.date, slot: r.slot, sport: r.sport, title: r.title, target: r.target })))}\nNO CUADRA:\n${problems.map((x) => `- ${x}`).join("\n")}\nDevuelve la semana COMPLETA corregida, en el mismo JSON, sin estropear lo que estaba bien.`, Math.min(130_000, left() - 25_000)).catch((e) => { console.error("[plan] repaso:", (e as Error).message); return null; });
    const second = again ? await tidy(clean(again.sesiones)) : [];
    if (again && second.length) { const p2 = review(second); if (!rows.length || p2.length <= problems.length) { plan = again; rows = second; problems = p2; } }
  }
  if (!rows.length) throw new Error("El entrenador no ha devuelto sesiones válidas");
  if (problems.length) {
    const f = fixWeek(rows, { ...check, busy: keptAhead, races: (check.races ?? []).filter((r) => !keptAhead.some((k) => k.date === r.date && k.sport === r.sport)) }, raceSession);
    rows = f.sessions; problems = review(rows);
    // El resumen hablaba de la semana sin corregir: se cuenta la que queda
    if (f.fixed.length) {
      const runs = rows.filter((r) => r.sport === "running" && !isExtra(r)), km = Math.round(runs.reduce((n, r) => n + sessionKm(r), 0)), hard = runs.filter(isHard).length, long = Math.max(0, ...runs.map((r) => sessionKm(r)));
      plan = { ...plan, resumen_semana: !runs.length ? "Semana sin correr: recuperación y lo que puedas hacer sin molestias." : `${runs.length} ${runs.length === 1 ? "día" : "días"} de running y unos ${km} km, ${hard ? `con ${hard === 1 ? "una sesión" : `${hard} sesiones`} de calidad` : "todo suave"}${long >= 9 ? ` y una tirada de ${Math.round(long)} km` : ""}.` };
    }
    if (f.fixed.length) console.log("[plan] corregido:", f.fixed.join(" · "));
  }
  await kvSet(`plan_repaso:${weekStartDate}`, { at: new Date().toISOString(), avisos: problems }).catch(() => null);

  // Un hueco del día ya ocupado (el día de carrera caben sus tres partes), y un running o una fuerza por día
  const taken = (r: Row) => keptAhead.some((k) => k.date === r.date && ((k.slot === r.slot && (!partOf(k) || !partOf(r) || partOf(k) === partOf(r))) || (k.sport === r.sport && !partOf(k) && !partOf(r))));
  let final = separateRaceDays(rows, events).map((r): Row => ({ date: r.date, slot: r.slot ?? "unico", sport: r.sport, title: r.title, details: r.details ?? null, why: r.why ?? null, target: r.target ?? null }))
    .filter((r) => !taken(r) && !(r.sport === "descanso" && keptAhead.some((k) => k.date === r.date)));
  const dupes = new Set(duplicateIds(final.map((r, i) => ({ ...r, id: String(i) }))));
  final = final.filter((_, i) => !dupes.has(String(i)));
  // Los pasos que irán al reloj, revisados uno a uno antes de guardarlos
  await Promise.all(final.map(async (r) => { r.target = (await ensureSteps(r, left() > 30_000)).target; }));
  // Primero entra lo nuevo y luego se quita lo viejo: si algo falla, la semana no se queda vacía
  if (final.length) {
    const { error } = await db().from("planned_workouts").insert(final.map((r) => ({ ...r, status: "planned" })));
    if (error) throw new Error(error.message);
  }
  if (replaced.length) await db().from("planned_workouts").delete().in("id", replaced.map((r) => r.id)).eq("status", "planned");

  await syncPlanToIntervals().catch(() => null); // al reloj (si Intervals.icu está conectado)

  await db().from("messages").insert({
    role: "coach",
    kind: "plan",
    content: `Semana del ${dayMonth(weekStartDate)} lista. ${plan.resumen_semana ?? ""}`.trim(),
    meta: { week: weekStartDate },
  });
  return plan.resumen_semana ?? "";
}
