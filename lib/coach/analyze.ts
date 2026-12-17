import "server-only";
import { db } from "../db";
import { generateJson } from "../ai";
import { ANALYSIS_INSTRUCTIONS, COACH_SYSTEM } from "./prompts";
import { activityLine, buildContext } from "./context";
import type { Activity, Analysis } from "../types";
import { getBoard } from "../kvdata";
import { ensureStreams } from "../streams";
import { metricsText, Similar } from "../activity-metrics";
import { buildSteps } from "../laps";
import { planStepsFor } from "../queries";
import { addDays } from "../dates";
import { upsertLearned } from "./notes";
import { sportLabel } from "../sports";

// Deportes con análisis completo; el resto, análisis corto centrado en carga y en el plan de running
const DEEP = new Set(["running", "hybrid", "crossfit"]);

interface AnalysisResponse extends Analysis { mensaje: string }

/** Últimas sesiones del mismo tipo y distancia parecida, para comparar. */
async function similarSessions(a: Activity): Promise<Similar[]> {
  if (!a.distance_m) return [];
  const { data } = await db()
    .from("activities")
    .select("local_date,distance_m,avg_speed,avg_hr")
    .eq("sport", a.sport)
    .neq("id", a.id)
    .gte("local_date", addDays(a.local_date, -75))
    .lt("start_time", a.start_time)
    .gte("distance_m", a.distance_m * 0.7)
    .lte("distance_m", a.distance_m * 1.3)
    .order("start_time", { ascending: false })
    .limit(4);
  return ((data || []) as { local_date: string; distance_m: number; avg_speed: number | null; avg_hr: number | null }[]).map((x) => ({
    date: x.local_date,
    km: Number(x.distance_m) / 1000,
    pace: x.avg_speed ? 1000 / x.avg_speed : null,
    hr: x.avg_hr,
  }));
}

/**
 * Analiza una actividad. Solo la PRIMERA vez escribe en el chat (y devuelve "mensaje" para el aviso).
 * Si se vuelve a analizar, actualiza el análisis y la nota sobre él, pero no repite el mensaje.
 */
export async function analyzeActivity(activityId: number): Promise<Analysis & { mensaje?: string }> {
  // El archivo completo (mapa, series, parciales/tramos) primero: las métricas salen de ahí
  const streams = await ensureStreams(activityId).catch(() => null);
  const { data, error } = await db().from("activities").select("*").eq("id", activityId).single();
  if (error || !data) throw new Error("Actividad no encontrada");
  const activity = data as Activity;
  const [ctx, board, similar] = await Promise.all([buildContext({ blindActivityId: activityId }), getBoard(activityId), similarSessions(activity)]);

  const { data: planned } = await db().from("planned_workouts").select("*").eq("date", activity.local_date);
  const plannedText = (planned || []).length
    ? (planned || []).map((p) => `- ${p.sport} · ${p.title}${p.details ? ` · ${p.details}` : ""}${p.why ? ` · objetivo: ${p.why}` : ""} (estado: ${p.status})`).join("\n")
    : "(nada planificado ese día)";

  const metrics = metricsText({
    sport: activity.sport,
    series: streams?.series ?? null,
    zones: streams?.zones ?? null,
    splits: activity.splits,
    steps: buildSteps(streams?.laps, await planStepsFor(activity).catch(() => null)),
    stepsSource: streams?.laps?.source,
    similar,
    current: { pace: activity.avg_speed ? 1000 / activity.avg_speed : null, hr: activity.avg_hr },
  });

  const result = await generateJson<AnalysisResponse>({
    system: COACH_SYSTEM,
    messages: [
      {
        role: "user",
        content: `CONTEXTO:\n${ctx.text}\n\n## ACTIVIDAD A ANALIZAR\n${activityLine(activity, board, { blind: true })}\n\n## MÉTRICAS CALCULADAS (exactas)\n${metrics}\n\n## PLANIFICADO ESE DÍA\n${plannedText}\n\n${ANALYSIS_INSTRUCTIONS}${DEEP.has(activity.sport) ? "" : `\n\nOJO: esta actividad es de ${sportLabel(activity.sport)}, no de running. Haz un análisis CORTO (cada campo en 1-2 frases, "claves" con 2-3 puntos como mucho): intensidad y carga por la FC y la duración, y sobre todo cómo afecta a su plan de running y a su recuperación de los próximos días. No analices técnica ni ritmos de ese deporte.`}`,
      },
    ],
    maxTokens: 3500,
    thinking: "medium",
  });

  const analysis: Analysis = {
    resumen: result.resumen ?? "",
    ejecucion: result.ejecucion ?? "",
    claves: Array.isArray(result.claves) ? result.claves.filter((x) => typeof x === "string" && x.trim()).slice(0, 6) : [],
    bien: result.bien ?? "",
    mejorar: result.mejorar ?? "",
    por_que: result.por_que ?? "",
    proximo: result.proximo ?? "",
    aprendido: typeof result.aprendido === "string" && result.aprendido.trim() ? result.aprendido.trim() : null,
    rpe_estimado: typeof result.rpe_estimado === "number" ? Math.round(result.rpe_estimado) : null,
    rpe_motivo: result.rpe_motivo ?? "",
    cumplimiento: result.cumplimiento ?? "no_planificado",
  };

  await db().from("activities").update({ analysis, analyzed_at: new Date().toISOString() }).eq("id", activityId);

  // Lo que aprende de ti: una nota por actividad (si se reanaliza, se actualiza en su sitio)
  if (analysis.aprendido) await upsertLearned(activityId, activity.local_date, analysis.aprendido).catch(() => null);

  // Mensaje al chat solo la primera vez que se analiza esta actividad
  const { count } = await db().from("messages").select("id", { count: "exact", head: true }).eq("kind", "analysis").eq("meta->>activity_id", String(activityId));
  const first = !count;
  if (result.mensaje && first) {
    await db().from("messages").insert({ role: "coach", kind: "analysis", content: result.mensaje, meta: { activity_id: activityId } });
  }
  return { ...analysis, mensaje: first ? result.mensaje : undefined };
}
