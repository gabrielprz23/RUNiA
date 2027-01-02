import { foldRaceDay, partOf } from "@/lib/race-day";
import { FAMILY_LABEL, workoutById } from "@/lib/coach/workouts";
import Link from "next/link";
import TabBar from "@/components/TabBar";
import Composer from "@/components/Composer";
import PlanButton from "@/components/PlanButton";
import { sportColor } from "@/components/SportTile";
import { IconBack, IconCheck, IconNext, IconX } from "@/components/icons";
import { setPlanStatus } from "@/app/actions";
import { addDays, DAY_ABBR, dayMonth, daysBetween, localDate, weekStart } from "@/lib/dates";
import { km, pace, duration } from "@/lib/format";
import { getWeek } from "@/lib/queries";
import { SPORT_LABEL, type Activity, type PlannedWorkout } from "@/lib/types";
import WorkoutSteps from "@/components/WorkoutSteps";
import { watchInfo } from "@/lib/watch";
import { getPlanLog } from "@/lib/coach/plan-changes";
import AskCoachButton from "@/components/AskCoachButton";
import { getPrediction, heatForPlans } from "@/lib/insights";
import { getEvents, pickNextEvent } from "@/lib/kvdata";
import { estimateHybrid, estimateRace } from "@/lib/race-estimate";
import { hybridFormat } from "@/lib/hybrid-race";
import { clockText } from "@/lib/predict";
import { kmText, minText, workoutSize } from "@/lib/workout-size";
import HelpLink from "@/components/HelpLink";
import StrengthSession from "@/components/StrengthSession";
import { FOCOS, cleanBlocks } from "@/lib/strength";
import type { HeatAdvice } from "@/lib/weather";

export const dynamic = "force-dynamic";

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const sp = await searchParams;
  const today = localDate();
  const ws = /^\d{4}-\d{2}-\d{2}$/.test(sp.semana || "") ? weekStart(sp.semana!) : weekStart(today);
  const [watchFor, weekLog, days, prediction, events] = await Promise.all([watchInfo(), getPlanLog(ws).catch(() => []), getWeek(ws), getPrediction(), getEvents()]);
  const nextEvent = pickNextEvent(events, today);
  const [estimate, hybridEst] = nextEvent ? await Promise.all([estimateRace(nextEvent).catch(() => null), estimateHybrid(nextEvent).catch(() => null)]) : [null, null];
  const isHybrid = !!nextEvent && !!hybridFormat(nextEvent.distance, nextEvent.name);
  const otherEvents = events.filter((e) => e.date >= today && e.id !== nextEvent?.id).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const heat = await heatForPlans(days.flatMap((d) => d.plans).filter((p) => p.date >= today && p.date <= addDays(today, 2)));
  const hasPlan = days.some((d) => d.plans.length);
  const daysToRace = nextEvent ? daysBetween(today, nextEvent.date) : null;
  const isPast = addDays(ws, 6) < today;

  return (
    <>
      <main className="screen" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 170px + var(--composer-extra, 0px))" }}>
        <header className="between">
          <Link href={`/plan?semana=${addDays(ws, -7)}`} className="icon-btn" aria-label="Semana anterior"><IconBack size={18} /></Link>
          <div className="stack" style={{ alignItems: "center", gap: 1 }}>
            <h1 className="h1 display">Plan</h1>
            <span className="xs muted" style={{ fontWeight: 600 }}>{dayMonth(ws)} – {dayMonth(addDays(ws, 6))} · {ws === weekStart(today) ? "esta semana" : isPast ? "semana pasada" : "próxima semana"}</span>
          </div>
          <Link href={`/plan?semana=${addDays(ws, 7)}`} className="icon-btn" aria-label="Semana siguiente"><IconNext /></Link>
        </header>

        {nextEvent ? (
          <section className="coach" style={{ gap: 12 }}>
            <div className="between">
              <div className="stack" style={{ gap: 3, minWidth: 0 }}>
                <span className="label" style={{ color: "var(--coach-muted)" }}>Próximo objetivo</span>
                <span className="h3 display">{nextEvent.name}</span>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>{nextEvent.distance} · {dayMonth(nextEvent.date)}{nextEvent.goal ? ` · ${nextEvent.goal}` : ""}</span>
              </div>
              {daysToRace != null && (
                <span className="chip yellow" style={{ flex: "none", alignSelf: "flex-start" }}>{daysToRace === 0 ? "¡Hoy!" : daysToRace <= 14 ? `${daysToRace} días` : `${Math.ceil(daysToRace / 7)} semanas`}</span>
              )}
            </div>
            {estimate ? (
              <div className="between" style={{ alignItems: "flex-end" }}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="xs" style={{ color: "var(--coach-muted)" }}>Estimación con tus datos</span>
                  <span className="num-lg">{clockText(estimate.seconds)}</span>
                  <span className="xs" style={{ color: "var(--coach-muted)" }}>Entre {clockText(estimate.low)} y {clockText(estimate.high)}</span>
                </div>
                <HelpLink href="/plan/estimacion" label="Cómo se calcula la estimación" />
              </div>
            ) : hybridEst ? (
              <div className="between" style={{ alignItems: "flex-end" }}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="xs" style={{ color: "var(--coach-muted)" }}>Ritmo de carrera · {hybridEst.format.label}</span>
                  <span className="num-lg">{clockText((hybridEst.fast + hybridEst.slow) / 2)} <span className="small" style={{ letterSpacing: 0 }}>/km</span></span>
                  <span className="xs" style={{ color: "var(--coach-muted)" }}>Entre {clockText(hybridEst.fast)} y {clockText(hybridEst.slow)}</span>
                </div>
                <HelpLink href="/plan/estimacion" label="Cómo se calcula el ritmo" />
              </div>
            ) : !isHybrid && prediction && prediction.carrera === nextEvent.name ? (
              <div className="stack" style={{ gap: 2 }}>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>Estimación de tu entrenador</span>
                <span className="num-lg">{prediction.tiempo}</span>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>{prediction.rango}</span>
              </div>
            ) : null}
            {otherEvents.length > 0 && (
              <div className="stack" style={{ gap: 4, borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 10 }}>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>Próximas carreras</span>
                {otherEvents.map((e) => {
                  const d = daysBetween(today, e.date);
                  return (
                    <span key={e.id} className="small" style={{ color: "var(--coach-ink)", display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                      <span>{dayMonth(e.date)} · {e.name}</span>
                      <span className="micro" style={{ fontWeight: 700, padding: "1px 6px", borderRadius: 6, background: "rgba(255,255,255,0.12)", color: "var(--coach-ink)" }}>{e.priority}</span>
                      <span className="xs" style={{ color: "var(--coach-muted)" }}>{d === 0 ? "hoy" : d === 1 ? "mañana" : d <= 14 ? `en ${d} días` : `en ${Math.round(d / 7)} sem.`}{e.date < (nextEvent?.date ?? "") ? " · antes de tu objetivo" : ""}</span>
                    </span>
                  );
                })}
              </div>
            )}
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <AskCoachButton note="Tu entrenador te escribirá en el chat los ritmos y la estrategia para el día de la carrera. Tu plan de entrenamiento no cambia." label={isHybrid ? "Plan de carrera por tramos" : "Plan de carrera km a km"} message={isHybrid ? `Prepárame el plan de carrera para ${nextEvent.name} (${nextEvent.distance}, ${nextEvent.date}): a qué ritmo correr cada tramo, cómo salir de cada estación, calentamiento previo y cómo gestionar si voy mejor o peor de lo previsto.` : `Prepárame el plan de carrera para ${nextEvent.name} (${nextEvent.distance}, ${nextEvent.date}): ritmo objetivo por kilómetros o tramos, cuándo tomar geles si hacen falta, calentamiento previo y cómo gestionar si voy mejor o peor de lo previsto.`} />
              <Link href="/perfil" className="small" style={{ color: "var(--coach-acc)", fontWeight: 600, alignSelf: "center" }}>Gestionar eventos</Link>
            </div>
          </section>
        ) : (
          <section className="card tight">
            <p className="body small">No tienes carreras apuntadas. <Link href="/perfil" style={{ fontWeight: 600 }}>Añade tu próximo evento</Link> y el plan se preparará para él.</p>
          </section>
        )}

        {!hasPlan && !isPast && (
          <section className="card">
            <p className="body">Esta semana todavía no tiene plan.</p>
            <PlanButton week={ws} />
          </section>
        )}

        {hasPlan && <WeekMix days={days} />}

        <section className="timeline">
          {days.map((d, i) => {
            const isToday = d.date === today;
            const unplannedActs = d.activities.filter((a) => !d.plans.some((p) => p.activity_id === a.id));
            const main = d.plans.find((p) => p.sport !== "descanso") ?? d.plans[0];
            const sport = main?.sport ?? unplannedActs[0]?.sport ?? "descanso";
            const col = sport === "descanso" ? "var(--rest)" : sportColor(sport);
            return (
              <div key={d.date} id={isToday ? "hoy" : undefined} className="tl-row" style={{ scrollMarginTop: "calc(env(safe-area-inset-top) + 20px)" }}>
                <div className="tl-rail">
                  <span className="tl-dot" style={{ borderColor: col, background: col, boxShadow: isToday ? "0 0 0 5px var(--accent-soft)" : undefined }} />
                  {i < days.length - 1 && <span className="tl-line" />}
                </div>
                <div className="stack-md" style={{ flex: 1, gap: 8, minWidth: 0, paddingBottom: i < days.length - 1 ? 18 : 0 }}>
                  <span className="label" style={{ color: isToday ? "var(--accent-ink)" : "var(--muted)" }}>{DAY_ABBR[i]} {Number(d.date.slice(8))}{isToday ? " · hoy" : ""}</span>
                  {d.plans.length === 0 && unplannedActs.length === 0 && <div className="session"><span className="session-title">{hasPlan ? "Descanso" : <span className="muted">Sin plan</span>}</span></div>}
                  {foldRaceDay(d.plans).map(({ plan: p, before, after }) => {
                    const part = (x: PlannedWorkout | null) => (x ? <RacePart plan={x} activity={d.activities.find((a) => a.id === x.activity_id)} watch={watchFor(x)} raceDone={p.status !== "planned" && p.status !== "changed"} /> : null);
                    return <PlanItem key={p.id} plan={p} activity={d.activities.find((a) => a.id === p.activity_id)} heat={heat.get(p.id)} watch={watchFor(p)} open={isToday} before={part(before)} after={part(after)} />;
                  })}
                  {unplannedActs.map((a) => (
                    <Link key={a.id} href={`/actividades/${a.id}`} className="session" style={{ color: "var(--ink)" }}>
                      <span className="session-title">{a.name || SPORT_LABEL[a.sport]} <span className="xs muted">(fuera de plan)</span></span>
                      <span className="small muted">{actSummary(a)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {weekLog.length > 0 && (
          <details className="card tight">
            <summary className="small muted" style={{ cursor: "pointer", fontWeight: 600 }}>Cambios esta semana ({weekLog.length})</summary>
            <ul className="small muted" style={{ margin: "8px 0 0", paddingLeft: 18, display: "grid", gap: 4 }}>
              {weekLog.map((l, i) => <li key={i}>{l.text}</li>)}
            </ul>
          </details>
        )}

        {hasPlan && !isPast && (
          <PlanButton week={ws} label="Regenerar el plan de la semana" subtle />
        )}
      </main>
      <Composer placeholder="¿Algún cambio? Cuéntaselo…" goToChat />
      <TabBar />
    </>
  );
}

function actSummary(a: Activity): string {
  const parts: string[] = [];
  if (a.distance_m) parts.push(`${km(a.distance_m)} km`);
  if (a.sport === "running" && a.avg_speed) parts.push(`${pace(a.avg_speed)} /km`);
  else if (a.duration_s) parts.push(duration(a.elapsed_s || a.duration_s));
  if (a.avg_hr) parts.push(`FC ${a.avg_hr}`);
  return parts.join(" · ");
}

/** Calentamiento o enfriamiento de una carrera: su recuadro, con su propio envío al reloj. Si no lo hace, no pasa nada. */
function RacePart({ plan, activity, watch, raceDone }: { plan: PlannedWorkout; activity?: Activity; watch: { id: string; sentAt: string | null; failed?: boolean } | null; raceDone: boolean }) {
  if (activity) return (
    <Link href={`/actividades/${activity.id}`} className="inset" style={{ color: "var(--ink)" }}>
      <span className="between"><span className="label">{plan.title}</span><IconCheck color="var(--ok)" /></span>
      <span className="small muted">{actSummary(activity)}</span>
    </Link>
  );
  if (raceDone) return null;
  const pasos = (plan.target as { pasos?: never[] } | null)?.pasos;
  if (!pasos?.length) return plan.details ? <div className="inset" style={{ gap: 4 }}><span className="label">{plan.title}</span><span className="small">{plan.details}</span></div> : null;
  return <WorkoutSteps steps={pasos} watch={watch} title={plan.title} />;
}

function PlanItem({ plan, activity, heat, watch, open, before, after }: { before?: React.ReactNode; after?: React.ReactNode; plan: PlannedWorkout; activity?: Activity; heat?: HeatAdvice; watch?: { id: string; sentAt: string | null; failed?: boolean } | null; open?: boolean }) {
  const color = sportColor(plan.sport);
  const status = plan.status;
  const blocks = plan.sport === "fuerza" ? cleanBlocks((plan.target as { bloques?: unknown } | null)?.bloques) : null;
  // Kilómetros (solo corriendo) y tiempo aproximados
  const size = plan.sport === "descanso" ? null : workoutSize(plan.target);
  const kms = size && plan.sport === "running" ? kmText(size) : null;
  const mins = size ? minText(size) : null;
  const foco = FOCOS[(plan.target as { foco?: string } | null)?.foco ?? ""];
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <details className={`session session-details${open ? " today" : ""}`} open={open} style={{ borderLeftColor: color }}>
          <summary className="stack" style={{ gap: 3 }}>
            <span className="session-title">
              {plan.slot === "manana" ? "Mañana · " : plan.slot === "tarde" ? "Tarde · " : ""}
              {plan.title}
            </span>
            <span className="small muted">
              {activity ? `Hecho: ${actSummary(activity)}` : status === "skipped" ? "No realizado" : plan.sport === "descanso" ? "Descanso" : blocks && foco && foco !== plan.title ? foco : SPORT_LABEL[plan.sport] ?? "Otro"}
              {!activity && status !== "skipped" && (kms || mins) && (
                <b style={{ color: "var(--ink)", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{kms && ` · ${size!.kmApprox ? "≈ " : ""}${kms} km`}{mins && ` · ≈ ${mins}`}</b>
              )}
            </span>
          </summary>
          <div className="stack-md" style={{ marginTop: 8 }}>
            {plan.details && <p className="body small">{plan.details}</p>}
            {!activity && (plan.target as { zapatilla?: string } | null)?.zapatilla && <p className="small muted" style={{ margin: 0 }}>Zapatillas: <b style={{ color: "var(--ink)" }}>{(plan.target as { zapatilla?: string }).zapatilla}</b></p>}
            {!activity && (() => { const t = plan.target as { parte?: string; ritmo?: string | null; pasos?: unknown[] } | null; return t?.parte === "carrera" && t.ritmo && !t.pasos?.length ? <p className="small muted" style={{ margin: 0 }}>Ritmo: <b style={{ color: "var(--ink)" }}>{t.ritmo}</b></p> : null; })()}
            {before}
            {!activity && <WorkoutSteps steps={(plan.target as { pasos?: never[] } | null)?.pasos} watch={watch} title={partOf(plan) === "carrera" ? "Carrera" : undefined} />}
            {after}
            {blocks && <StrengthSession blocks={blocks} />}
            {!activity && heat?.text && <div className="note">{heat.text}</div>}
            {(() => { const w = workoutById((plan.target as { tipo?: string } | null)?.tipo); return w ? <span className="xs muted">Trabaja: <b style={{ color: "var(--ink)" }}>{FAMILY_LABEL[w.familia]}</b> · {w.nombre}</span> : null; })()}
            {plan.why && <p className="body small"><b>Por qué:</b> {plan.why}</p>}
            {activity && <Link href={`/actividades/${activity.id}`} className="small" style={{ fontWeight: 600 }}>Ver actividad →</Link>}
            {plan.sport !== "descanso" && !activity && (
              <div className="row" style={{ gap: 8 }}>
                {status !== "done" && (
                  <form action={setPlanStatus}><input type="hidden" name="id" value={plan.id} /><input type="hidden" name="status" value="done" /><button className="btn small secondary">Marcar hecho</button></form>
                )}
                {status !== "skipped" ? (
                  <form action={setPlanStatus}><input type="hidden" name="id" value={plan.id} /><input type="hidden" name="status" value="skipped" /><button className="btn small secondary">No lo hice</button></form>
                ) : (
                  <form action={setPlanStatus}><input type="hidden" name="id" value={plan.id} /><input type="hidden" name="status" value="planned" /><button className="btn small secondary">Deshacer</button></form>
                )}
              </div>
            )}
          </div>
        </details>
        {plan.sport !== "descanso" && (
          status === "done" || activity ? (
            <span className="status" style={{ background: "var(--ok-soft)" }} aria-label="Hecho"><IconCheck color="var(--ok)" /></span>
          ) : status === "skipped" ? (
            <span className="status" style={{ background: "var(--warn-soft)" }} aria-label="No realizado"><IconX color="var(--warn-ink)" /></span>
          ) : null
        )}
      </div>
    </div>
  );
}

/** Reparto de la semana por deporte (minutos previstos o hechos). */
function WeekMix({ days }: { days: import("@/lib/queries").DayView[] }) {
  const mins = new Map<string, number>();
  let rest = 0;
  for (const d of days) {
    const plans = d.plans.filter((p) => p.sport !== "descanso");
    if (!plans.length && !d.activities.length) { rest++; continue; }
    for (const p of plans) {
      const z = workoutSize(p.target);
      mins.set(p.sport, (mins.get(p.sport) || 0) + (z.min || (z.km ? z.km * 6 : 45)));
    }
  }
  const total = [...mins.values()].reduce((a, b) => a + b, 0) + rest * 20;
  if (!total) return null;
  const runKm = days.flatMap((d) => d.plans).filter((p) => p.sport === "running").reduce((s, p) => s + (workoutSize(p.target).km ?? 0), 0);
  const parts = [...mins.entries()].map(([k, v]) => ({ k, v, label: k === "running" && runKm ? `${SPORT_LABEL[k]} · ${Math.round(runKm)} km` : `${SPORT_LABEL[k] ?? k} · ${Math.round(v)}′` }));
  return (
    <section className="stack" style={{ gap: 8 }}>
      <div style={{ display: "flex", gap: 2, borderRadius: 5, overflow: "hidden" }} aria-hidden="true">
        {parts.map((p) => <span key={p.k} style={{ flex: p.v, height: 10, background: sportColor(p.k) }} />)}
        {rest > 0 && <span style={{ flex: rest * 20, height: 10, background: "var(--rest)" }} />}
      </div>
      <div className="legend">
        {parts.map((p) => <span key={p.k}><i style={{ background: sportColor(p.k) }} />{p.label}</span>)}
        {rest > 0 && <span><i style={{ background: "var(--rest)" }} />{rest} descanso{rest > 1 ? "s" : ""}</span>}
      </div>
    </section>
  );
}
