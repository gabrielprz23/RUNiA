import "server-only";
import { myWatch } from "../watch-brand";
import { sessionType, splitsNote } from "./judge";
import type { PlanStep } from "../laps";
import { db, kvGet } from "../db";
import { addDays, DAY_NAMES, localDate, localTime, weekStart, weekdayIndex } from "../dates";
import { km, pace, clock } from "../format";
import type { Activity, Message, PlannedWorkout, Profile, Wellness } from "../types";
import { SPORT_LABEL } from "../types";
import { boardToText, normalizeParts } from "../board";
import { glossaryFor } from "../exercises";
import { sportCatalog, weekTemplateText } from "../sports";
import { getPlanLog } from "./plan-changes";
import { pacesText, trainingPaces, zonesText } from "./paces";
import { ailmentsText, getAilments } from "./ailments";
import { pauseText } from "./strength-planning";
import { blocksText, cleanBlocks, pausesBetween, strengthCatalogForPrompt } from "../strength";
import { hrvTrend } from "../readiness";
import { shoeUsesLabel } from "../shoe-types";
import { getWeekTemplate, getPauses, getCustomSports, getCatalog, getBoards, getShoes, shoeKms, getCheckin, getAthlete, getEvents, ageOn, pickNextEvent } from "../kvdata";
import { currentVdot, estimateHybrid, estimateRace, estimateText, hybridText } from "../race-estimate";
import { hybridFormat } from "../hybrid-race";
import { hybridGuide } from "./workouts";
import { isExtra, partOrder } from "../race-day";
import { getLoads, getPrediction, getReadiness, getWellness, heatForPlans } from "../insights";

export interface CoachContext {
  text: string;
  refs: Map<string, string>; // "p1" → uuid del entreno planificado
}

export function activityLine(a: Activity, board?: Parameters<typeof normalizeParts>[0] & { notas?: string | null } | null, opts: { blind?: boolean; splitsNote?: string; noSplits?: boolean } = {}): string {
  const parts = [
    `${a.local_date} (${DAY_NAMES[weekdayIndex(a.local_date)]}) ${localTime(a.start_time)}`,
    SPORT_LABEL[a.sport] ?? a.sport,
    a.name ?? "",
  ];
  if (a.distance_m) parts.push(`${km(a.distance_m, 2)} km`);
  if (a.duration_s) parts.push(`tiempo ${clock(a.duration_s)}`);
  if (a.elapsed_s && a.duration_s && a.elapsed_s - a.duration_s > 120) parts.push(`total con pausas ${clock(a.elapsed_s)}`);
  if (a.avg_speed && (a.sport === "running" || a.sport === "hybrid")) parts.push(`${pace(a.avg_speed)}/km`);
  if (a.avg_hr) parts.push(`FC media ${a.avg_hr}${a.max_hr ? ` / máx ${a.max_hr}` : ""}`);
  if (a.cadence) parts.push(`cadencia ${Math.round(a.cadence)}`);
  if (a.elevation_gain) parts.push(`desnivel +${Math.round(a.elevation_gain)} m`);
  if (a.training_effect) parts.push(`efecto aeróbico ${Number(a.training_effect).toFixed(1)}`);
  // "blind": al analizar esta sesión, el entrenador no ve cómo dice que se ha sentido (para dar su nota sin dejarse llevar)
  if (a.rpe && !opts.blind) parts.push(`RPE ${a.rpe}/10`);
  if (a.feel && !opts.blind) parts.push(`sensación ${a.feel}`);
  if (a.user_note) parts.push(`nota: "${a.user_note}"`);
  if ((a.sport === "hybrid" || a.sport === "crossfit") && !board) parts.push("pizarra aún sin subir (ya se la ha pedido la app: no insistas)");
  if (board) parts.push(`PIZARRA (sesión completa): ${boardToText(normalizeParts(board), board.notas).replace(/\n+/g, " | ")}`);
  if (a.splits?.length && !opts.noSplits) {
    if (a.splits[0].kind === "tramo") {
      parts.push(
        "tramos de carrera entre estaciones: " +
          a.splits.map((s) => `${s.n}) ${km(s.distance_m, 2)} km en ${clock(s.duration_s)} a ${pace(s.distance_m / s.duration_s)}/km${s.avg_hr ? ` FC ${s.avg_hr}${s.max_hr ? `/${s.max_hr}` : ""}` : ""}`).join("; "),
      );
    } else if (a.sport === "running") {
      parts.push(`parciales por km${opts.splitsNote ?? ""}: ` + a.splits.map((s) => `${s.n}:${pace(s.distance_m / s.duration_s)}${s.avg_hr ? `@${s.avg_hr}` : ""}`).join(" "));
    }
  }
  return parts.filter(Boolean).join(" · ");
}

/** Kilómetros y ritmo de una sesión planificada. */
function planSize(p: PlannedWorkout): string {
  const t = (p.target ?? {}) as { distancia_km?: unknown; duracion_min?: unknown; ritmo?: unknown }, out: string[] = [];
  if (Number(t.distancia_km) > 0) out.push(`${String(t.distancia_km).replace(".", ",")} km`);
  else if (Number(t.duracion_min) > 0) out.push(`${t.duracion_min} min`);
  if (p.sport === "running" && typeof t.ritmo === "string" && t.ritmo.trim()) out.push(t.ritmo.trim().slice(0, 40));
  return out.length ? ` · ${out.join(" · ")}` : "";
}
const planState = (p: PlannedWorkout, today: string) => p.status === "done" ? "HECHA" : p.status === "skipped" ? "NO la hizo" : p.date < today ? "SIN REGISTRO (ya pasó y no consta que la hiciera)" : "pendiente";

/** Una línea corta de una actividad (sin parciales ni pizarra), para las semanas anteriores. */
function briefLine(a: Activity): string {
  const p = [`${a.local_date}`, SPORT_LABEL[a.sport] ?? a.sport, a.name ?? ""];
  if (a.distance_m) p.push(`${km(a.distance_m, 1)} km`);
  if (a.duration_s) p.push(clock(a.duration_s));
  if (a.avg_speed && (a.sport === "running" || a.sport === "hybrid")) p.push(`${pace(a.avg_speed)}/km`);
  if (a.avg_hr) p.push(`FC ${a.avg_hr}`);
  if (a.rpe) p.push(`RPE ${a.rpe}`);
  return p.filter(Boolean).join(" · ");
}

function wellnessLine(w: Wellness, all: Wellness[] = []): string {
  const p: string[] = [w.date];
  const t = hrvTrend(w, all.filter((x) => x.date < w.date).slice(-30));
  const hrvState = w.hrv_status ? ` estado Garmin ${w.hrv_status}${t.direction ? ` (por ${t.direction} de su base${t.low != null ? ` ${t.low}-${t.high}` : ""})` : ""}` : "";
  if (w.resting_hr) p.push(`FC reposo ${w.resting_hr}`);
  if (w.hrv_last_night) p.push(`VFC noche ${w.hrv_last_night}${w.hrv_weekly_avg ? ` (media 7d ${w.hrv_weekly_avg})` : ""}${hrvState}`);
  if (w.sleep_seconds) p.push(`sueño ${(w.sleep_seconds / 3600).toFixed(1)} h${w.sleep_score ? ` (nota ${w.sleep_score})` : ""}`);
  if (w.body_battery_high) p.push(`body battery ${w.body_battery_low ?? "?"}-${w.body_battery_high}`);
  if (w.stress_avg) p.push(`estrés ${w.stress_avg}`);
  return p.join(" · ");
}

/**
 * compact (para analizar una actividad, que si no tarda mucho): detalle completo solo de los últimos 7 días,
 * resumen de una línea del resto, menos conversación y solo la próxima semana del plan.
 */
export async function buildContext(opts: { focusWeek?: string; messages?: number; blindActivityId?: number; compact?: boolean } = {}): Promise<CoachContext> {
  const today = localDate();
  const thisWeek = weekStart(today);
  const planFrom = addDays(thisWeek, -7);
  const planTo = addDays(opts.focusWeek ?? thisWeek, 13);

  const [profileRes, actsRes, wellRes, planRes, msgRes, volRes] = await Promise.all([
    db().from("profile").select("*").eq("id", 1).maybeSingle(),
    db().from("activities").select("*").gte("local_date", addDays(today, -28)).order("start_time", { ascending: true }),
    db().from("wellness_daily").select("*").gte("date", addDays(today, -7)).order("date", { ascending: true }),
    db().from("planned_workouts").select("*").gte("date", planFrom).lte("date", planTo).order("date").order("slot"),
    db().from("messages").select("*").order("created_at", { ascending: false }).limit(opts.messages ?? (opts.compact ? 6 : 16)),
    db().from("activities").select("local_date,distance_m,sport").gte("local_date", addDays(thisWeek, -7 * 8)).in("sport", ["running", "hybrid"]),
  ]);

  const profile = (profileRes.data || {}) as Profile;
  const acts = (actsRes.data || []) as Activity[];
  const well = (wellRes.data || []) as Wellness[];
  const plan = ((planRes.data || []) as PlannedWorkout[]).sort((a, b) => (a.date === b.date && a.slot === b.slot ? partOrder(a) - partOrder(b) : 0));
  const msgs = ((msgRes.data || []) as Message[]).reverse();

  const [boards, wellAll, shoes, prediction, todayCheckin, athlete, events, catalog, weekTpl, customSports] = await Promise.all([
    getBoards(acts.filter((a) => a.sport === "hybrid" || a.sport === "crossfit").map((a) => a.id)),
    getWellness(),
    getShoes(),
    getPrediction(),
    getCheckin(today),
    getAthlete(),
    getEvents(),
    getCatalog(),
    getWeekTemplate(),
    getCustomSports(),
  ]);
  const glossary = glossaryFor([...boards.values()].map((b) => normalizeParts(b)), catalog);
  const nextEvent = pickNextEvent(events, today);
  const estimate = nextEvent ? await estimateRace(nextEvent, today).catch(() => null) : null;
  // La próxima competición híbrida (HYROX, DEKA…), sea o no su objetivo principal
  const hybridEv = (nextEvent && hybridFormat(nextEvent.distance, nextEvent.name) ? nextEvent : null) ?? events.find((e) => e.date >= today && hybridFormat(e.distance, e.name)) ?? null;
  const hybridFmt = hybridEv ? hybridFormat(hybridEv.distance, hybridEv.name) : null;
  const hybridEst = hybridEv ? await estimateHybrid(hybridEv, today).catch(() => null) : null;
  const vdot = estimate?.vdot ?? (await currentVdot(today).catch(() => null)), paces = vdot ? trainingPaces(vdot) : null;
  const zones = zonesText((await kvGet<{ floors: number[] | null }>("hr_zones").catch(() => null))?.floors, athlete.max_hr);
  const age = ageOn(athlete.birth_date, today);
  const [readiness, loadInfo, heat, kms] = await Promise.all([
    getReadiness(today, wellAll),
    getLoads(8, wellAll),
    heatForPlans(plan.filter((p) => p.date >= today && p.date <= addDays(today, 2))),
    shoeKms(shoes),
  ]);

  const [weekLog, ailments, allPauses] = await Promise.all([getPlanLog(today).catch(() => []), getAilments(), getPauses()]);
  const pauses = pausesBetween(allPauses, today, addDays(today, 60));
  const refs = new Map<string, string>();
  const lineOf = new Map<string, string>();
  plan.forEach((p, i) => {
    const ref = `p${i + 1}`;
    const blocks = p.sport === "fuerza" ? cleanBlocks((p.target as { bloques?: unknown } | null)?.bloques) : null;
    refs.set(ref, p.id);
    lineOf.set(p.id, `[${ref}] ${p.date} (${DAY_NAMES[weekdayIndex(p.date)]}${p.slot !== "unico" ? `, ${p.slot}` : ""}) · ${SPORT_LABEL[p.sport] ?? p.sport} · ${p.title} ${planSize(p)} · ${planState(p, today)}${p.details ? ` · ${p.details.replace(/\s+/g, " ").slice(0, 220)}` : ""}${blocks ? ` · ejercicios: ${blocksText(blocks)}` : ""}`);
  });
  // La semana actual, día a día (también los días sin sesión), para que no se invente lo que hay
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(thisWeek, i));
  const thisWeekLines = weekDays.map((d) => {
    const ps = plan.filter((p) => p.date === d);
    const head = `${DAY_NAMES[weekdayIndex(d)]} ${d}${d === today ? " (HOY)" : ""}:`;
    return ps.length ? `${head}\n${ps.map((p) => `  ${lineOf.get(p.id)}`).join("\n")}` : `${head} descanso (sin sesiones)`;
  });
  const planLines = plan
    .filter((p) => !weekDays.includes(p.date) && (!opts.compact || (p.date > today && p.date <= addDays(today, 7))))
    .map((p) => lineOf.get(p.id)!);
  // Actividades: en compacto, detalle de los últimos 7 días y una línea corta del resto (la que se analiza va aparte)
  const detailFrom = addDays(today, -7);
  // Junto a los parciales, qué tipo de sesión era: en un fartlek o un progresivo, los km desiguales son lo pedido
  const noteOf = (a: Activity) => {
    if (a.sport !== "running") return "";
    const linked = plan.filter((p) => p.activity_id === a.id), p = linked[0] ?? plan.find((x) => x.date === a.local_date && x.sport === "running");
    if (linked.some(isExtra)) return " · calentamiento o enfriamiento de la carrera de ese día";
    const race = events.some((e) => e.date === a.local_date && (a.distance_m ?? 0) > 2500);
    return splitsNote(sessionType({ tipo: p?.target?.tipo, title: p?.title, details: p?.details, name: a.name, pasos: Array.isArray(p?.target?.pasos) ? (p.target.pasos as PlanStep[]) : null, planned: !!p, race }));
  };
  const actLines = acts
    .filter((a) => !(opts.compact && a.id === opts.blindActivityId))
    .map((a) => (opts.compact && a.local_date < detailFrom ? briefLine(a) : activityLine(a, boards.get(a.id), { blind: a.id === opts.blindActivityId, splitsNote: noteOf(a) })));
  // En el chat: lo que le dijiste en los análisis de los últimos días (para poder hablar de ellos y corregirlos)
  const analysisLines = opts.compact ? [] : acts
    .filter((a) => a.analysis && a.local_date >= addDays(today, -4))
    .map((a) => {
      const an = a.analysis!;
      return `${a.local_date} · ${SPORT_LABEL[a.sport] ?? a.sport}${a.name ? ` (${a.name})` : ""}: ${[an.resumen, an.ejecucion && `frente al plan: ${an.ejecucion}`, an.claves?.length && `claves: ${an.claves.join(" / ")}`, an.mejorar && `a mejorar: ${an.mejorar}`, an.proximo && `próximos: ${an.proximo}`].filter(Boolean).join(" | ")}`;
    });

  // Volumen semanal de carrera: lo corrido a pie y, aparte, los tramos del hybrid. Las semanas a cero también cuentan
  const volRows = (volRes.data || []) as { local_date: string; distance_m: number | null; sport: string }[];
  const volLines = Array.from({ length: 9 }, (_, k) => addDays(thisWeek, -7 * (8 - k))).map((w) => {
    const sum = (sp: string) => volRows.filter((x) => x.sport === sp && weekStart(x.local_date) === w).reduce((n, x) => n + Number(x.distance_m || 0), 0), run = sum("running"), hyb = sum("hybrid");
    return { w, n: run + hyb, text: `semana del ${w}${w === thisWeek ? " (EN CURSO, aún no ha terminado)" : ""}: ${km(run)} km corriendo${hyb ? ` + ${km(hyb)} km en tramos de hybrid` : ""}` };
  }).filter((x, k, all) => all.slice(0, k + 1).some((y) => y.n > 0)).map((x) => x.text);

  const reloj = await myWatch().catch(() => null);
  const watchLine = !reloj || reloj.id === "garmin" ? "" : `Reloj: ${reloj.name}. ${reloj.sesiones === "no" ? "NO recibe sesiones: nunca digas que se la has mandado al reloj; las consulta en la app." : reloj.sesiones === "parcial" ? "Según el modelo puede no recibir las sesiones: no des por hecho que las tiene en el reloj." : "Recibe las sesiones de carrera."}`;

  const text = [
    `HOY: ${today} (${DAY_NAMES[weekdayIndex(today)]}), son las ${localTime(new Date().toISOString())}. Semana actual: del lunes ${thisWeek} al domingo ${addDays(thisWeek, 6)}. MAÑANA: ${DAY_NAMES[weekdayIndex(addDays(today, 1))]} ${addDays(today, 1)}.`,
    "",
    "## PERFIL",
    profile.name ? `Nombre: ${profile.name}` : "",
    [age ? `${age} años` : "", athlete.sex || "", athlete.weight_kg ? `${athlete.weight_kg} kg` : "", athlete.height_cm ? `${athlete.height_cm} cm` : "", athlete.max_hr ? `FC máx. ${athlete.max_hr}` : "", athlete.rest_hr ? `FC reposo ${athlete.rest_hr}` : "", athlete.lthr ? `FC umbral (LTHR) ${athlete.lthr}` : "", athlete.zones_method ? `zonas de Garmin por ${athlete.zones_method}` : ""].filter(Boolean).join(" · "),
    zones,
    watchLine,
    profile.about ? `Sobre él:\n${profile.about}` : "Sobre él: (aún sin rellenar)",
    profile.goals ? `Objetivos:\n${profile.goals}` : "",
    "",
    "## SU SEMANA TIPO (la define él en la app)",
    weekTemplateText(weekTpl, customSports),
    pauses.length ? pauseText(pauses) : "",
    ...(opts.compact || opts.focusWeek ? [] : ["", "## FUERZA Y MOVILIDAD (para cuando te pida una sesión)", "Material: solo peso corporal salvo que sepas que tiene otra cosa.", strengthCatalogForPrompt()]),
    "",
    "## DEPORTES (clave = nombre · carga)",
    sportCatalog(customSports).map((sp) => `${sp.key} = ${sp.label} · ${sp.intensity}`).join("; "),
    "",
    "## PRÓXIMOS EVENTOS (prioridad A = carrera objetivo: el plan se periodiza para ella)",
    events.filter((e) => e.date >= today).map((e) => `${e.date} · ${e.name} · ${e.distance} · prioridad ${e.priority}${e.goal ? ` · objetivo: ${e.goal}` : ""}${e.place ? ` · ${e.place}` : ""}${e.start ? ` · salida ${e.start}` : ""}${nextEvent?.id === e.id ? " ← OBJETIVO ACTUAL" : ""}`).join("\n") || "(ninguno)",
    hybridEv && hybridFmt ? `\n## COMPETICIÓN HÍBRIDA: ${hybridEv.name} (${hybridEv.date}, prioridad ${hybridEv.priority})\n${hybridGuide(hybridFmt.label, String(hybridFmt.total / 1000).replace(".", ","))}\n${hybridEst ? hybridText(hybridEst) : ""}\n` : "",
    profile.coach_notes ? `Cosas que debes recordar:\n${profile.coach_notes}` : "",
    "",
    paces ? `## RITMOS DE ENTRENAMIENTO (calculados por la app con su forma actual: usa estos)\n${pacesText(paces)}\n` : "## RITMOS DE ENTRENAMIENTO\nTodavía no hay datos para calcularlos: usa esfuerzo percibido.\n",
    "## VOLUMEN DE CARRERA POR SEMANA",
    volLines.join("\n") || "(sin datos)",
    "",
    "## ACTIVIDADES ÚLTIMOS 28 DÍAS",
    actLines.join("\n") || "(sin actividades)",
    glossary ? `Abreviaturas de las pizarras: ${glossary}` : "",
    ...(analysisLines.length ? ["", "## TUS ANÁLISIS RECIENTES (lo que le dijiste de cada entreno)", ...analysisLines] : []),
    "",
    "## SALUD ÚLTIMOS 7 DÍAS",
    well.map((w) => wellnessLine(w, wellAll)).join("\n") || "(sin datos)",
    "",
    "## MOLESTIAS ABIERTAS (la única lista que vale)",
    ailmentsText(ailments, today),
    "",
    "## ESTADO DE HOY (informativo)",
    readiness.level === "sin_datos"
      ? "Sin datos suficientes todavía."
      : `${readiness.nota != null ? `Nota de recuperación ${readiness.nota}/100 (${readiness.notaParts.map((p) => `${p.label} ${p.value}`).join(", ")}). ` : ""}${readiness.level.toUpperCase()}${readiness.streakBad >= 2 ? ` (${readiness.streakBad} días seguidos por debajo)` : ""}. ${[...readiness.reasons, ...readiness.positives].join("; ")}`,
    todayCheckin ? `Cómo dice que viene hoy: piernas ${todayCheckin.piernas}/5, ánimo ${todayCheckin.animo}/5.` : "",
    "",
    "## CARGA SEMANAL (TRIMP de todos sus deportes)",
    loadInfo.loads.map((l) => `semana del ${l.week}: ${l.total}${Object.keys(l.bySport).length ? ` (${Object.entries(l.bySport).map(([k, v]) => `${k} ${v}`).join(", ")})` : ""}`).join("\n"),
    loadInfo.ramp.message ?? "",
    "",
    "## PREVISIÓN DE CALOR PARA LAS PRÓXIMAS SESIONES",
    [...heat.entries()].map(([id, h]) => {
      const p = plan.find((x) => x.id === id)!;
      return `${p.date} ${p.title}: ${h.feels}°C de sensación a las ${h.hour}:00${h.text ? ` → ${h.text}` : ""}`;
    }).join("\n") || "(sin datos)",
    "",
    "## ZAPATILLAS",
    shoes.shoes.filter((x) => !x.retired).map((x) => `${x.name} — ${shoeUsesLabel(x) ?? "uso sin indicar (dedúcelo por el modelo)"}: ${Math.round(kms.get(x.id) || 0)} km`).join("\n") || "(no tiene zapatillas apuntadas en la app: no recomiendes ninguna; si sale el tema, dile que las añada en Perfil → Zapatillas)",
    estimate && nextEvent ? `\n## ESTIMACIÓN DE CARRERA (calculada por la app con sus datos; es la que ve él: úsala tal cual, no des otra cifra)\n${estimateText(nextEvent.name, estimate)}` : prediction && prediction.carrera === nextEvent?.name ? `\n## TU ÚLTIMA ESTIMACIÓN\n${prediction.carrera}: ${prediction.tiempo} (${prediction.rango}), ${localDate(prediction.at)}` : "",
    "",
    "## ESTA SEMANA — lo que hay AHORA MISMO en el plan (esto es la verdad; si en la conversación se habló de otra cosa que no aparece aquí, NO se aplicó)",
    thisWeekLines.join("\n"),
    "",
    "## OTRAS SEMANAS DEL PLAN (un día sin sesiones es descanso)",
    planLines.join("\n") || "(nada)",
    weekLog.length ? `Cambios ya hechos esta semana: ${weekLog.map((l) => l.text).join(" · ")}` : "",
    "",
    "## CONVERSACIÓN RECIENTE",
    msgs.map((m) => {
      const att = (m.meta as { attachment?: { resumen?: string } } | null)?.attachment;
      const content = opts.compact && m.content.length > 400 ? `${m.content.slice(0, 400)}…` : m.content;
      return `${m.role === "user" ? "ATLETA" : "TÚ"} (${localDate(m.created_at)} ${localTime(m.created_at)}): ${content}${att ? ` [adjuntó: ${att.resumen || "un archivo"}]` : ""}${(m.meta as { plan_changes?: number } | null)?.plan_changes ? " [cambios ya aplicados en el plan]" : ""}`;
    }).join("\n") || "(sin mensajes)",
  ]
    .filter((l) => l !== undefined)
    .join("\n");

  return { text, refs };
}
