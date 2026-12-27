import "server-only";
import { db } from "../db";
import { generateJson } from "../ai";
import { ANALYSIS_INSTRUCTIONS, COACH_SYSTEM } from "./prompts";
import { activityLine, buildContext } from "./context";
import type { Activity, Analysis } from "../types";
import { getBoard, getBoards } from "../kvdata";
import type { Split } from "../types";
import { ensureStreams } from "../streams";
import { metricsText, sessionShape, Similar } from "../activity-metrics";
import { buildSteps } from "../laps";
import { planStepsFor } from "../queries";
import { addDays } from "../dates";
import { forgetLearned, upsertLearned } from "./notes";
import { sportLabel } from "../sports";
import { effortRules } from "./effort";
import { blocksText, cleanBlocks } from "../strength";
import { reportAilment, type AilmentReport } from "./ailments";

// Deportes con análisis completo; el resto, análisis corto centrado en carga y en el plan de running
const DEEP = new Set(["running", "hybrid", "crossfit"]);

interface AnalysisResponse extends Analysis { mensaje: string; molestia?: AilmentReport | null }

/** ¿Habla de frenarse, aflojar, apagarse o ir irregular? */
export function blamesPace(r: Partial<AnalysisResponse>): boolean {
  const text = [r.resumen, r.ejecucion, ...(Array.isArray(r.claves) ? r.claves : []), r.mejorar, r.aprendido, r.mensaje, r.proximo].filter(Boolean).join(" ");
  return /(?<!\p{L})(fren(o|ó|a|as|aste|ado|azo|ando|ar|arte)(?!\p{L})|afloj|apag(a|á|ó|o|u)|desinfl|baj[oó]n|irregular|aceler|(baj(a|ó|as|aste|ado|ar|ando)|cae[rs]?|ca[ií]ste|cay[oó]|ca[ií]do|perd\p{L}*|pierdes?)\s+(el |de |tu |mucho el |un poco el )?ritmo|(km|kil[oó]metros?) m[aá]s lentos?|m[aá]s lentos? (en|del) (el )?(km|kil))/iu.test(text);
}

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

/** Resumen de los tramos de carrera de un hybrid/CrossFit: ritmo y FC medios (ponderados por tiempo). */
function tramoSummary(splits: Split[] | null | undefined): { n: number; km: number; pace: number | null; hr: number | null } | null {
  const ts = (splits || []).filter((s) => s.kind === "tramo" && s.distance_m > 0 && s.duration_s > 0);
  if (!ts.length) return null;
  const dist = ts.reduce((a, s) => a + s.distance_m, 0);
  const time = ts.reduce((a, s) => a + s.duration_s, 0);
  const withHr = ts.filter((s) => s.avg_hr);
  const hrTime = withHr.reduce((a, s) => a + s.duration_s, 0);
  return {
    n: ts.length,
    km: dist / 1000,
    pace: time / (dist / 1000),
    hr: hrTime ? Math.round(withHr.reduce((a, s) => a + (s.avg_hr as number) * s.duration_s, 0) / hrTime) : null,
  };
}
const mmss = (secPerKm: number) => `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, "0")}`;

/** Sus últimas sesiones del mismo deporte (no running) para comparar: duración, FC, tramos de carrera y pizarra. */
async function sportHistory(a: Activity): Promise<string> {
  const { data } = await db()
    .from("activities")
    .select("id,local_date,duration_s,avg_hr,max_hr,training_effect,splits")
    .eq("sport", a.sport)
    .neq("id", a.id)
    .gte("local_date", addDays(a.local_date, -90))
    .lt("start_time", a.start_time)
    .order("start_time", { ascending: false })
    .limit(8);
  const rows = (data || []) as { id: number; local_date: string; duration_s: number | null; avg_hr: number | null; max_hr: number | null; training_effect: number | null; splits: Split[] | null }[];
  const gym = a.sport === "hybrid" || a.sport === "crossfit";
  const boards = await getBoards(rows.map((r) => r.id)).catch(() => new Map());
  const line = (date: string, dur: number | null, hr: number | null, max: number | null, te: number | null, splits: Split[] | null, formato?: string) => {
    const t = gym ? tramoSummary(splits) : null;
    return `${date}: ${dur ? `${Math.round(dur / 60)} min` : "?"}${hr ? `, FC media ${hr}${max ? `/máx ${max}` : ""}` : ""}${te ? `, efecto aeróbico ${Number(te).toFixed(1)}` : ""}${gym ? (t ? `, ${t.n} tramos de carrera (${t.km.toFixed(1)} km) a ${t.pace ? mmss(t.pace) : "?"}/km${t.hr ? ` con FC ${t.hr}` : ""}` : ", sin tramos de carrera") : ""}${formato ? ` · pizarra: ${formato}` : ""}`;
  };
  const tramos = rows.map((r) => tramoSummary(r.splits)).filter((t): t is NonNullable<typeof t> => !!t && !!t.pace);
  const usual = tramos.length ? tramos.map((t) => t.pace as number).sort((x, y) => x - y)[Math.floor(tramos.length / 2)] : null;
  return [
    `HOY → ${line(a.local_date, a.duration_s ?? null, a.avg_hr ?? null, a.max_hr ?? null, a.training_effect ?? null, a.splits)}`,
    ...(rows.length ? rows.map((r) => line(r.local_date, r.duration_s, r.avg_hr, r.max_hr, r.training_effect, r.splits, boards.get(r.id)?.formato)) : ["(no hay sesiones anteriores de este deporte para comparar)"]),
    usual ? `Su ritmo HABITUAL en los tramos de carrera de ${sportLabel(a.sport)} (mediana): ${mmss(usual)}/km.` : "",
  ].filter(Boolean).join("\n");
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
  const run = activity.sport === "running";
  const [ctx, board, similar, history] = await Promise.all([
    buildContext({ blindActivityId: activityId, compact: true }),
    getBoard(activityId),
    run ? similarSessions(activity) : Promise.resolve([]),
    run ? Promise.resolve("") : sportHistory(activity).catch(() => ""),
  ]);

  const { data: planned } = await db().from("planned_workouts").select("*").eq("date", activity.local_date);
  const plannedText = (planned || []).length
    ? (planned || []).map((p) => `- ${p.sport} · ${p.title}${p.details ? ` · ${p.details}` : ""}${p.sport === "fuerza" && cleanBlocks(p.target?.bloques) ? ` · ejercicios: ${blocksText(cleanBlocks(p.target.bloques)!)}` : ""}${p.why ? ` · objetivo: ${p.why}` : ""} (estado: ${p.status})`).join("\n")
    : "(nada planificado ese día)";

  const pasos = run ? await planStepsFor(activity).catch(() => null) : null;
  const steps = buildSteps(streams?.laps, pasos);
  // El plan enlazado a esta actividad (o el de correr de ese día) y el nombre dicen si llevaba cambios de ritmo
  const runPlan = (planned || []).filter((p) => p.sport === "running");
  const shape = run ? sessionShape({ splits: activity.splits, pasos, steps, series: streams?.series ?? null, text: [activity.name, activity.user_note, ...runPlan.map((p) => `${p.title} ${p.details ?? ""}`)].join(" ") }) : null;
  const metrics = metricsText({
    shape,
    sport: activity.sport,
    series: streams?.series ?? null,
    zones: streams?.zones ?? null,
    splits: activity.splits,
    steps,
    pasos,
    stepsSource: streams?.laps?.source,
    similar,
    current: { pace: activity.avg_speed ? 1000 / activity.avg_speed : null, hr: activity.avg_hr },
  });

  const started = Date.now();
  let result = await generateJson<AnalysisResponse>({
    system: COACH_SYSTEM,
    messages: [
      {
        role: "user",
        content: `CONTEXTO:\n${ctx.text}\n\n## ACTIVIDAD A ANALIZAR\n${activityLine(activity, board, { blind: true, noSplits: !!shape?.varied })}\n\n## MÉTRICAS CALCULADAS (exactas)\n${metrics}${history ? `\n\n## SUS ÚLTIMAS SESIONES DE ${sportLabel(activity.sport).toUpperCase()} (para comparar)\n${history}` : ""}\n\n## PLANIFICADO ESE DÍA\n${plannedText}\n\n${effortRules(activity.sport, sportLabel(activity.sport))}\n\n${ANALYSIS_INSTRUCTIONS}${DEEP.has(activity.sport) ? "" : `\n\nOJO: esta actividad es de ${sportLabel(activity.sport)}, no de running. Haz un análisis CORTO (cada campo en 1-2 frases, "claves" con 2-3 puntos como mucho): intensidad y carga por la FC y la duración, y qué le aporta. No propongas suavizar los próximos entrenos por esto salvo que haya un choque claro. No analices técnica ni ritmos de ese deporte.`}`,
      },
    ],
    maxTokens: 3500,
    thinking: "medium",
    slow: true,
  });

  // Última comprobación: en una sesión con cambios de ritmo, que no haya tomado una recuperación por un bajón
  if (shape?.varied && Date.now() - started < 130_000 && blamesPace(result)) {
    const fixed = await generateJson<AnalysisResponse>({
      system: COACH_SYSTEM,
      messages: [{
        role: "user",
        content: `Este análisis tuyo es de una sesión con CAMBIOS DE RITMO (fartlek, series, rectas…). Repásalo y corrige SOLO las frases que tomen por un fallo ir más lento en una recuperación, en el calentamiento o en el enfriamiento, o más rápido en la parte fuerte, y las que hablen de irregularidad o de caída de ritmo comparando km con km. Quítalas o cámbialas por algo que sí se sostenga con los datos. Lo que compare repeticiones fuertes entre sí es válido: déjalo. El resto, igual.\n\n## DATOS\n${metrics}\n\n## PLANIFICADO ESE DÍA\n${plannedText}\n\n## TU ANÁLISIS\n${JSON.stringify(result)}\n\nDevuelve SOLO el JSON completo, con los mismos campos.`,
      }],
      maxTokens: 3500,
      thinking: "medium",
      slow: true,
    }).catch(() => null);
    if (fixed?.resumen && fixed.mejorar) result = { ...result, ...fixed, rpe_estimado: result.rpe_estimado };
  }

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

  // Si en la nota del entreno cuenta una molestia (o que ya se le ha pasado), se apunta
  if (activity.user_note) await reportAilment(result.molestia).catch(() => null);

  // Lo que aprende de ti: una nota por actividad (si se reanaliza, se actualiza en su sitio)
  if (analysis.aprendido) await upsertLearned(activityId, activity.local_date, analysis.aprendido).catch(() => null);
  else await forgetLearned(activityId).catch(() => null);

  // Mensaje al chat solo la primera vez que se analiza esta actividad
  const { count } = await db().from("messages").select("id", { count: "exact", head: true }).eq("kind", "analysis").eq("meta->>activity_id", String(activityId));
  const first = !count;
  if (result.mensaje && first) {
    await db().from("messages").insert({ role: "coach", kind: "analysis", content: result.mensaje, meta: { activity_id: activityId } });
  }
  return { ...analysis, mensaje: first ? result.mensaje : undefined };
}
