import "server-only";
import { db } from "./db";
import { addDays, localDate, localHour, weekStart, weekdayIndex } from "./dates";
import { getReadiness, heatForPlans } from "./insights";
import { onceADay, sendPush } from "./push";
import { weeklyReview } from "./coach/review";
import { generateWeek, weekPlanned } from "./coach/plan";
import { getAilments, seriousAilment, stopsRunning } from "./coach/ailments";
import { analyzeActivity } from "./coach/analyze";
import { waitForBoard } from "./coach/board-wait";
import { getTask, resumeTasks } from "./coach/tasks";
import { resumeChat } from "./coach/chat-task";
import { ensureStreams } from "./streams";
import { kvGet, kvSet } from "./db";
import { dedupeNotesOnce } from "./coach/notes";
import { reclassifyOthersOnce } from "./reclassify";
import { syncGarminHr } from "./streams";
import { syncPlanToIntervals } from "./intervals";
import { dropUnrecordedExtras, separateRaceDaysInPlan } from "./coach/race-day";
import { isExtra, partOrder } from "./race-day";
import { raceEveJob } from "./coach/race-eve";
import { dropDuplicatePlans } from "./coach/dupes";
import type { PlannedWorkout } from "./types";

const QUALITY = /series|tempo|umbral|fartlek|ritmo|calidad|cuestas|intervalo|cruise|test|progresiv/i;

export function isQuality(p: PlannedWorkout): boolean {
  const z = String((p.target as { zona?: string } | null)?.zona || "");
  return p.sport === "running" && (QUALITY.test(p.title) || /Z[345]/.test(z));
}

async function plansFor(date: string): Promise<PlannedWorkout[]> {
  const { data } = await db().from("planned_workouts").select("*").eq("date", date).order("slot");
  return ((data || []) as PlannedWorkout[]).filter((p) => p.sport !== "descanso").sort((a, b) => (a.slot === b.slot ? partOrder(a) - partOrder(b) : 0));
}

/** Se ejecuta en cada sincronización automática (cada 20 min). Cada aviso sale una sola vez al día. */
export async function runScheduledJobs(now = new Date()): Promise<string[]> {
  const done: string[] = [];
  const today = localDate(now);
  const hour = localHour(now);
  const wd = weekdayIndex(today);
  if (await dedupeNotesOnce().catch(() => false)) done.push("notas-limpias");
  { const n = await reclassifyOthersOnce().catch(() => 0); if (n) done.push(`deportes reconocidos: ${n}`); }
  if (await syncGarminHr().catch(() => false)) done.push("datos de pulso de Garmin");
  { const n = await separateRaceDaysInPlan().catch((e) => { console.error("[carrera]", (e as Error).message); return 0; }); if (n) done.push(`día de carrera separado: ${n}`); }
  await dropUnrecordedExtras().catch(() => 0);
  { const n = await dropDuplicatePlans().catch(() => 0); if (n) done.push(`sesiones repetidas quitadas: ${n}`); }
  {
    const r = await syncPlanToIntervals().catch((e) => ({ sent: 0, removed: 0, errors: [(e as Error).message] }));
    if (r.sent || r.removed) done.push(`reloj: ${r.sent} enviadas, ${r.removed} quitadas`);
    if (r.errors.length) done.push(`reloj-error: ${r.errors[0]}`);
  }

  { const n = await resumeTasks().catch((e) => { console.error("[tareas]", (e as Error).message); return 0; }); if (n) done.push(`pizarras y análisis retomados: ${n}`); }

  if (await resumeChat().catch((e) => { console.error("[chat]", (e as Error).message); return false; })) done.push("respuesta del chat retomada");

  // ---- Reintentar análisis que fallaron (p. ej. Gemini saturado o sin cupo) ----
  // Los 3 primeros intentos seguidos; después, uno cada 3 horas (así entra cuando se renueva el cupo a las 9:00)
  {
    const { data } = await db().from("activities").select("id").is("analysis", null).gte("local_date", addDays(today, -3)).not("sport", "in", "(other,descanso)").order("start_time", { ascending: false }).limit(8);
    for (const row of data || []) {
      if (await getTask(row.id).catch(() => null)) continue; // ya hay un análisis o una pizarra en marcha
      if (await waitForBoard(row.id).catch(() => false)) continue; // espera a la pizarra
      const key = `analysis_retry:${row.id}`;
      const raw = await kvGet<number | { tries: number; last: string }>(key);
      const st = typeof raw === "number" ? { tries: raw, last: new Date(0).toISOString() } : raw ?? { tries: 0, last: new Date(0).toISOString() };
      const since = now.getTime() - Date.parse(st.last);
      if (st.tries >= 10 || (st.tries >= 3 && since < 3 * 3600_000)) continue;
      await kvSet(key, { tries: st.tries + 1, last: now.toISOString() });
      try {
        await ensureStreams(row.id);
        const a = await analyzeActivity(row.id);
        if (a.mensaje) await sendPush("Análisis de tu entreno", a.mensaje, `/actividades/${row.id}`);
        done.push(`analysis-${row.id}`);
      } catch (e) {
        done.push(`analysis-error-${row.id}: ${(e as Error).message}`);
      }
      break;
    }
  }

  // ---- Mañana: entreno de hoy + estado ----
  if (hour >= 8 && hour < 11) {
    const plans = await plansFor(today);
    const readiness = await getReadiness(today);
    const ready = readiness.level !== "sin_datos" || hour >= 10;
    if (plans.length && ready && (await onceADay("morning", today))) {
      const heat = await heatForPlans(plans);
      const what = plans.filter((p) => !isExtra(p)).map((p) => p.title).join(" + ");
      let body = `Hoy: ${what}${readiness.nota != null ? ` · recuperación ${readiness.nota}/100` : ""}.`;
      const hot = [...heat.values()].find((h) => h.text);
      if (hot) body += ` ${hot.text}`;
      const quality = plans.find(isQuality);
      // Solo si lleva 3 días o más con la recuperación baja de verdad. Una mala noche no se comenta.
      if (quality && readiness.level === "rojo" && readiness.streakBad >= 3) {
        const msg = `Buenos días. Hoy toca ${quality.title}. Llevas ${readiness.streakBad} días con la recuperación baja, así que tú decides: si te notas bien, adelante con el plan. Si prefieres moverlo, dímelo y te lo cambio.`;
        await db().from("messages").insert({ role: "coach", kind: "morning", content: msg });
        body = msg;
      }
      await sendPush("Entreno de hoy", body, "/");
      done.push("morning");
    }
  }

  // ---- Víspera de un evento: mensaje trabajado del entrenador ----
  { const r = await raceEveJob(now, hour).catch((e) => `víspera-error: ${(e as Error).message}`); if (r) done.push(r); }

  // ---- Noche antes: recordatorio del entreno de mañana ----
  if (hour >= 21 && hour < 22) {
    const tomorrow = addDays(today, 1);
    const plans = (await plansFor(tomorrow)).filter((p) => p.sport !== "padel");
    if (plans.length && (await onceADay("evening", today))) {
      const heat = await heatForPlans(plans);
      const hot = [...heat.values()].find((h) => h.text);
      const shoe = plans.map((p) => (p.target as { zapatilla?: string } | null)?.zapatilla).find(Boolean);
      await sendPush("Entreno de mañana", `Mañana toca: ${plans.filter((p) => !isExtra(p)).map((p) => p.title).join(" + ")}${shoe ? `, con las ${shoe}` : ""}.${hot ? ` ${hot.text}` : " Deja la ropa preparada esta noche."}`, "/plan");
      done.push("evening");
    }
  }

  // ---- Si no ha entrenado: el entrenador pregunta ----
  if (hour >= 23) {
    const missed = (await plansFor(today)).filter((p) => (p.sport === "running" || p.sport === "hybrid") && p.status === "planned" && !p.activity_id && !isExtra(p));
    // Con una lesión seria abierta no se le pregunta por qué no ha corrido
    if (missed.length && !seriousAilment((await getAilments()).filter(stopsRunning), today) && (await onceADay("missed", today))) {
      const msg = `Hoy tocaba ${missed.map((p) => p.title).join(" y ")} y no me ha llegado nada de tu reloj. ¿Qué ha pasado? Cuéntamelo y reajusto la semana.`;
      await db().from("messages").insert({ role: "coach", kind: "missed", content: msg });
      await sendPush("Tu entrenador", msg, "/entrenador");
      done.push("missed");
    }
  }

  // ---- Lesión seria abierta: el entrenador pregunta cada 4 días (si no, nunca sabría que ya está bien) ----
  if (hour >= 10 && hour < 13) {
    const bad = seriousAilment(await getAilments(), today);
    if (bad && bad.ultima <= addDays(today, -4)) {
      const key = "lesion_pregunta", last = await kvGet<string>(key).catch(() => null);
      if (!last || last <= addDays(today, -4)) {
        await kvSet(key, today);
        const msg = `¿Cómo sigue tu lesión (${bad.zona})? Cuéntame si puedes caminar y trotar sin dolor, y ajusto el plan a cómo estés.`;
        await db().from("messages").insert({ role: "coach", kind: "chat", content: msg });
        await sendPush("Tu entrenador", msg, "/entrenador");
        done.push("lesion-pregunta");
      }
    }
  }

  // ---- Domingo: revisión de la semana y plan de la siguiente. Si la IA falla, se repite (también el lunes) hasta que salga ----
  const sunday = wd === 6 && hour >= 18, monday = wd === 0 && hour < 22;
  if (sunday || monday) {
    const end = sunday ? today : addDays(today, -1), next = addDays(weekStart(end), 7);
    const started = sunday || (await weekPlanned(weekStart(end))); // el lunes, solo para quien ya venía con plan
    if (started && !(await kvGet(`notified:weekly-review:${end}`)) && (await attempt(`revision:${end}`, now))) {
      try {
        const msg = await weeklyReview(end);
        await kvSet(`notified:weekly-review:${end}`, true);
        if (msg) await sendPush("Revisión de la semana", msg, "/entrenador");
        done.push("review");
      } catch (e) {
        done.push(`review-error: ${(e as Error).message}`);
      }
      return done; // el plan va en la siguiente pasada para no pasarnos de tiempo
    }
    if (started && (await shouldPlan(next)) && (await attempt(`plan:${next}`, now))) {
      try {
        const resumen = await generateWeek(next);
        await sendPush("Semana lista", resumen || "Ya tienes el plan de la semana.", "/plan");
        done.push("plan");
      } catch (e) {
        done.push(`plan-error: ${(e as Error).message}`);
      }
    }
  }
  return done;
}

/** Hay que preparar esa semana: no se ha preparado nunca. Unas sesiones sueltas (un cambio hablado en el chat) no son un plan. */
async function shouldPlan(week: string): Promise<boolean> {
  return !(await weekPlanned(week));
}

/** Los dos primeros intentos, seguidos; después, uno cada hora. Como mucho 14. */
async function attempt(what: string, now: Date): Promise<boolean> {
  const key = `intento:${what}`, st = (await kvGet<{ n: number; at: string }>(key)) ?? { n: 0, at: new Date(0).toISOString() };
  if (st.n >= 14 || (st.n >= 2 && now.getTime() - Date.parse(st.at) < 55 * 60_000)) return false;
  await kvSet(key, { n: st.n + 1, at: now.toISOString() });
  return true;
}
