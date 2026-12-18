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
import type { HeatAdvice } from "@/lib/weather";

export const dynamic = "force-dynamic";

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const sp = await searchParams;
  const today = localDate();
  const ws = /^\d{4}-\d{2}-\d{2}$/.test(sp.semana || "") ? weekStart(sp.semana!) : weekStart(today);
  const [watchFor, weekLog, days, prediction, events] = await Promise.all([watchInfo(), getPlanLog(ws).catch(() => []), getWeek(ws), getPrediction(), getEvents()]);
  const nextEvent = pickNextEvent(events, today);
  const otherEvents = events.filter((e) => e.date >= today && e.id !== nextEvent?.id).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const heat = await heatForPlans(days.flatMap((d) => d.plans).filter((p) => p.date >= today && p.date <= addDays(today, 2)));
  const hasPlan = days.some((d) => d.plans.length);
  const daysToRace = nextEvent ? daysBetween(today, nextEvent.date) : null;
  const isPast = addDays(ws, 6) < today;

  return (
    <>
      <main className="screen" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 170px)" }}>
        <header className="stack-md">
          <h1 className="h1 display">Plan</h1>
          <div className="between card tight" style={{ flexDirection: "row", padding: 4 }}>
            <Link href={`/plan?semana=${addDays(ws, -7)}`} className="icon-btn" style={{ border: 0 }} aria-label="Semana anterior"><IconBack size={18} /></Link>
            <div className="stack" style={{ alignItems: "center", gap: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{dayMonth(ws)} – {dayMonth(addDays(ws, 6))}</span>
              <span className="xs muted">{ws === weekStart(today) ? "Esta semana" : isPast ? "Semana pasada" : "Próxima semana"}</span>
            </div>
            <Link href={`/plan?semana=${addDays(ws, 7)}`} className="icon-btn" style={{ border: 0 }} aria-label="Semana siguiente"><IconNext /></Link>
          </div>
        </header>

        {nextEvent ? (
          <section className="coach" style={{ gap: 12 }}>
            <div className="between">
              <div className="stack" style={{ gap: 3, minWidth: 0 }}>
                <span className="label" style={{ color: "var(--coach-muted)" }}>Próximo objetivo</span>
                <span className="display" style={{ fontSize: 18, fontWeight: 700 }}>{nextEvent.name}</span>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>{nextEvent.distance} · {dayMonth(nextEvent.date)}{nextEvent.goal ? ` · ${nextEvent.goal}` : ""}</span>
              </div>
              {daysToRace != null && (
                <div className="stack" style={{ alignItems: "center", justifyContent: "center", width: 60, height: 60, borderRadius: "50%", border: "3px solid var(--accent)", gap: 0, flex: "none" }}>
                  <span style={{ fontSize: 18, fontWeight: 700 }}>{daysToRace <= 14 ? daysToRace : Math.ceil(daysToRace / 7)}</span>
                  <span className="xs" style={{ color: "var(--coach-muted)", fontSize: 10 }}>{daysToRace <= 14 ? "días" : "sem."}</span>
                </div>
              )}
            </div>
            {prediction && prediction.carrera === nextEvent.name && (
              <div className="stack" style={{ gap: 2 }}>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>Estimación de tu entrenador</span>
                <span style={{ fontWeight: 700 }}>{prediction.tiempo} <span style={{ fontWeight: 400, color: "var(--coach-ink)" }}>({prediction.rango})</span></span>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>{prediction.motivo}</span>
              </div>
            )}
            {otherEvents.length > 0 && (
              <div className="stack" style={{ gap: 4, borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 10 }}>
                <span className="xs" style={{ color: "var(--coach-muted)" }}>Próximas carreras</span>
                {otherEvents.map((e) => {
                  const d = daysBetween(today, e.date);
                  return (
                    <span key={e.id} className="small" style={{ color: "var(--coach-ink)", display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                      <span>{dayMonth(e.date)} · {e.name}</span>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 6px", borderRadius: 6, background: "rgba(255,255,255,0.12)", color: "var(--coach-ink)" }}>{e.priority}</span>
                      <span className="xs" style={{ color: "var(--coach-muted)" }}>{d === 0 ? "hoy" : d === 1 ? "mañana" : d <= 14 ? `en ${d} días` : `en ${Math.round(d / 7)} sem.`}{e.date < (nextEvent?.date ?? "") ? " · antes de tu objetivo" : ""}</span>
                    </span>
                  );
                })}
              </div>
            )}
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <AskCoachButton label="Plan de carrera km a km" message={`Prepárame el plan de carrera para ${nextEvent.name} (${nextEvent.distance}, ${nextEvent.date}): ritmo objetivo por kilómetros o tramos, cuándo tomar geles si hacen falta, calentamiento previo y cómo gestionar si voy mejor o peor de lo previsto.`} />
              <Link href="/perfil" className="small" style={{ color: "#AEB9FF", fontWeight: 600, alignSelf: "center" }}>Gestionar eventos</Link>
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

        <section className="stack-md" style={{ gap: 8 }}>
          {days.map((d, i) => {
            const isToday = d.date === today;
            const unplannedActs = d.activities.filter((a) => !d.plans.some((p) => p.activity_id === a.id));
            return (
              <div key={d.date} className={`card tight${isToday ? " focus" : ""}`}>
                <div className="day-row">
                  <div className="day-num">
                    <span className="xs" style={{ color: isToday ? "var(--accent-ink)" : "var(--muted)", fontWeight: isToday ? 700 : 400 }}>{isToday ? "HOY" : DAY_ABBR[i]}</span>
                    <b>{Number(d.date.slice(8))}</b>
                  </div>
                  <div className="stack-md" style={{ flex: 1, gap: 8, minWidth: 0 }}>
                    {d.plans.length === 0 && unplannedActs.length === 0 && <div className="session" style={{ borderLeftColor: "var(--rest)" }}><span className="session-title">{hasPlan ? "Descanso" : <span className="muted">Sin plan</span>}</span></div>}
                    {d.plans.map((p) => (
                      <PlanItem key={p.id} plan={p} activity={d.activities.find((a) => a.id === p.activity_id)} heat={heat.get(p.id)} watch={watchFor(p)} />
                    ))}
                    {unplannedActs.map((a) => (
                      <Link key={a.id} href={`/actividades/${a.id}`} className="session" style={{ borderLeftColor: sportColor(a.sport), color: "var(--ink)" }}>
                        <span className="session-title">{a.name || SPORT_LABEL[a.sport]} <span className="xs muted">(fuera de plan)</span></span>
                        <span className="small muted">{actSummary(a)}</span>
                      </Link>
                    ))}
                  </div>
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
          <details className="card tight">
            <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Rehacer la semana entera</summary>
            <p className="body small">Tu entrenador vuelve a diseñar lo que queda pendiente. Lo que ya has hecho se mantiene.</p>
            <PlanButton week={ws} label="Rehacer semana" />
          </details>
        )}
      </main>
      <Composer placeholder="¿Has cambiado algo? Cuéntaselo…" goToChat />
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

function PlanItem({ plan, activity, heat, watch }: { plan: PlannedWorkout; activity?: Activity; heat?: HeatAdvice; watch?: { id: string; sentAt: string | null; failed?: boolean } | null }) {
  const color = sportColor(plan.sport);
  const status = plan.status;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <details className="session session-details" style={{ borderLeftColor: color }}>
          <summary className="stack" style={{ gap: 3 }}>
            <span className="session-title">
              {plan.slot === "manana" ? "Mañana · " : plan.slot === "tarde" ? "Tarde · " : ""}
              {plan.title}
            </span>
            <span className="small muted">
              {activity ? `Hecho: ${actSummary(activity)}` : status === "skipped" ? "No realizado" : plan.sport === "descanso" ? "Descanso" : SPORT_LABEL[plan.sport] ?? "Otro"}
            </span>
          </summary>
          <div className="stack-md" style={{ marginTop: 8 }}>
            {plan.details && <p className="body small">{plan.details}</p>}
            {!activity && (plan.target as { zapatilla?: string } | null)?.zapatilla && <p className="small muted" style={{ margin: 0 }}>Zapatillas: <b style={{ color: "var(--ink)" }}>{(plan.target as { zapatilla?: string }).zapatilla}</b></p>}
            {!activity && <WorkoutSteps steps={(plan.target as { pasos?: never[] } | null)?.pasos} watch={watch} />}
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
