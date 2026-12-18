import { FAMILY_LABEL, workoutById } from "@/lib/coach/workouts";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isOnboarded } from "@/lib/onboarding";
import TabBar from "@/components/TabBar";
import ThemeToggle from "@/components/ThemeToggle";
import SyncButton from "@/components/SyncButton";
import PlanButton from "@/components/PlanButton";
import { sportColor } from "@/components/SportTile";
import { BASE_SPORTS } from "@/lib/sports";

const ORDER = BASE_SPORTS.map((s) => s.key);
import { IconCheck, IconUser } from "@/components/icons";
import { db } from "@/lib/db";
import { DAY_SHORT, daysBetween, greeting, localDate, longDate, weekStart } from "@/lib/dates";
import { hoursMin, km } from "@/lib/format";
import { getProfile, getWeek, weekStats } from "@/lib/queries";
import { SPORT_LABEL, type Activity, type PlannedWorkout } from "@/lib/types";
import ReadinessCard from "@/components/ReadinessCard";
import WorkoutSteps from "@/components/WorkoutSteps";
import { watchInfo } from "@/lib/watch";
import { heatForPlans, getWellness } from "@/lib/insights";
import { computeReadiness } from "@/lib/readiness";
import { getCheckin, getEvents, pickNextEvent } from "@/lib/kvdata";
import { weekStreak } from "@/lib/streak";
import { addDays } from "@/lib/dates";
import type { HeatAdvice } from "@/lib/weather";

export const dynamic = "force-dynamic";

export default async function Hoy() {
  const today = localDate();
  const ws = weekStart(today);
  // Todo a la vez (antes iba una cosa detrás de otra)
  const [onboarded, watchFor, days, profile, wellness, checkin, histRes, events] = await Promise.all([
    isOnboarded(),
    watchInfo(),
    getWeek(ws),
    getProfile(),
    getWellness(45),
    getCheckin(today),
    db().from("planned_workouts").select("date,sport,status,activity_id").gte("date", addDays(ws, -70)).lte("date", today),
    getEvents(),
  ]);
  if (!onboarded) redirect("/bienvenida");
  const nextEvent = pickNextEvent(events, today);
  const readiness = computeReadiness(wellness.filter((x) => x.date <= today), today, checkin);
  const streak = weekStreak((histRes.data || []) as never[], today);
  const todayView = days.find((d) => d.date === today)!;
  const heat = await heatForPlans(todayView.plans);
  const stats = weekStats(days);
  // Leyenda: solo los deportes de esta semana y de las últimas semanas
  const recent = new Set<string>([
    ...days.flatMap((d) => [...d.activities.map((a) => a.sport), ...d.plans.map((p) => p.sport)]),
    ...((histRes.data || []) as { sport: string }[]).map((p) => p.sport),
  ]);
  const weekSports = [...recent].filter((k) => !/^(descanso|other|rest)$/i.test(k.trim())).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).slice(0, 5);
  const hasPlan = days.some((d) => d.plans.length > 0);
  const daysToRace = nextEvent ? daysBetween(today, nextEvent.date) : null;

  return (
    <>
      <main className="screen">
        <header className="between" style={{ alignItems: "flex-start" }}>
          <div className="stack">
            <span className="small muted">{longDate(today)}</span>
            <h1 className="h1 display">{greeting()}{profile.name ? `, ${profile.name}` : ""}</h1>
            {nextEvent && daysToRace != null && (
              <span className="chip" style={{ marginTop: 6 }}>
                {nextEvent.name} · {daysToRace === 0 ? "¡hoy!" : daysToRace <= 14 ? `faltan ${daysToRace} días` : `faltan ${Math.ceil(daysToRace / 7)} semanas`}
              </span>
            )}
            {streak.weeks > 0 && (
              <span className="chip padel" style={{ marginTop: 4 }}>Racha: {streak.weeks} semana{streak.weeks === 1 ? "" : "s"} cumpliendo</span>
            )}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <SyncButton />
            <ThemeToggle />
            <Link href="/perfil" className="icon-btn" aria-label="Perfil y ajustes"><IconUser /></Link>
          </div>
        </header>

        <section className="card">
          <div className="between">
            <h2 className="h3 display">Esta semana</h2>
            <Link href="/plan" className="small" style={{ fontWeight: 600 }}>Ver plan</Link>
          </div>
          <div className="grid3">
            <div className="stack" style={{ gap: 2 }}>
              <span className="stat-value">{km(stats.runKm * 1000)}{stats.plannedKm > 0 && <small> / {Math.round(stats.plannedKm)} km</small>}</span>
              <span className="stat-label">km corriendo</span>
            </div>
            <div className="stack" style={{ gap: 2 }}>
              <span className="stat-value">{stats.done}{stats.plannedSessions > 0 && <small> / {stats.plannedSessions}</small>}</span>
              <span className="stat-label">actividades</span>
            </div>
            <div className="stack" style={{ gap: 2 }}>
              <span className="stat-value">{hoursMin(stats.totalSeconds)}</span>
              <span className="stat-label">en total</span>
            </div>
          </div>
          {stats.plannedKm > 0 && (
            <div className="progress"><div style={{ width: `${Math.min(100, (stats.runKm / stats.plannedKm) * 100)}%` }} /></div>
          )}
          <div className="week">
            {days.map((d, i) => {
              const sports = [...new Set([...d.activities.map((a) => a.sport), ...d.plans.filter((p) => p.sport !== "descanso").map((p) => p.sport)])];
              const done = d.activities.length > 0;
              const isToday = d.date === today;
              const bg = sports.length === 0 ? undefined : sports.length === 1 ? sportColor(sports[0]) : `linear-gradient(90deg, ${sportColor(sports[0])} 50%, ${sportColor(sports[1])} 50%)`;
              return (
                <div key={d.date} className="week-day">
                  <span style={isToday ? { fontWeight: 700, color: "var(--ink)" } : undefined}>{DAY_SHORT[i]}</span>
                  {isToday && !done ? (
                    <span className="dot today" />
                  ) : (
                    <span className="dot" style={done && bg ? { background: bg } : sports.length ? { boxShadow: `inset 0 0 0 2px ${sportColor(sports[0])}`, background: "transparent" } : undefined}>
                      {done && <IconCheck color="#fff" />}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="legend">
            {weekSports.map((k) => <span key={k}><i style={{ background: sportColor(k) }} />{SPORT_LABEL[k]}</span>)}
            <span><i style={{ background: "var(--rest)" }} />Descanso</span>
          </div>
        </section>

        {todayView.plans.length === 0 ? (
          <section className="card">
            <span className="label">Entreno de hoy</span>
            {hasPlan ? (
              <><h2 className="h2 display" style={{ margin: "4px 0 0" }}>Descanso</h2><p className="body muted">Hoy toca descansar.</p></>
            ) : (
              <>
                <p className="body">Todavía no hay plan para esta semana. Tu entrenador la prepara con tus datos y tu semana fija.</p>
                <PlanButton week={ws} />
              </>
            )}
          </section>
        ) : (
          todayView.plans.map((p) => <TodayCard key={p.id} plan={p} activities={todayView.activities} heat={heat.get(p.id)} watch={watchFor(p)} />)
        )}

        <ReadinessCard r={readiness} checkin={checkin} />

      </main>
      <TabBar />
    </>
  );
}

function TodayCard({ plan, activities, heat, watch }: { plan: PlannedWorkout; activities: Activity[]; heat?: HeatAdvice; watch?: { id: string; sentAt: string | null; failed?: boolean } | null }) {
  const t = (plan.target || {}) as { distancia_km?: number; duracion_min?: number; ritmo?: string; zona?: string; pasos?: never[]; zapatilla?: string; tipo?: string };
  const done = plan.status === "done" || activities.some((a) => a.id === plan.activity_id);
  const chipClass = plan.sport === "running" ? "chip" : `chip ${plan.sport}`;
  return (
    <section className="card">
      <div className="between">
        <span className="label">{plan.slot === "manana" ? "Hoy por la mañana" : plan.slot === "tarde" ? "Hoy por la tarde" : "Entreno de hoy"}</span>
        <span className={chipClass}>{done ? "Hecho ✓" : SPORT_LABEL[plan.sport]}</span>
      </div>
      <h2 className="h2 display">{plan.title}</h2>
      {workoutById(t.tipo) && <span className="xs muted">Trabaja: <b style={{ color: "var(--ink)" }}>{FAMILY_LABEL[workoutById(t.tipo)!.familia]}</b> · {workoutById(t.tipo)!.nombre}</span>}
      {(t.distancia_km || t.duracion_min || t.zona || t.ritmo) && (
        <div className="grid3">
          {t.distancia_km ? <div className="stack" style={{ gap: 2 }}><span className="stat-value">{t.distancia_km} km</span><span className="stat-label">distancia</span></div> : null}
          {t.duracion_min ? <div className="stack" style={{ gap: 2 }}><span className="stat-value">~{t.duracion_min} min</span><span className="stat-label">duración</span></div> : null}
          {t.zona || t.ritmo ? <div className="stack" style={{ gap: 2 }}><span className="stat-value" style={{ fontSize: 16 }}>{t.zona || t.ritmo}</span><span className="stat-label">intensidad</span></div> : null}
        </div>
      )}
      {plan.details && <p className="body">{plan.details}</p>}
      {t.zapatilla && <ShoeLine name={t.zapatilla} />}
      {!done && <WorkoutSteps steps={t.pasos} watch={watch} />}
      {!done && heat?.text && <div className="note">{heat.text}</div>}
      {plan.why && (
        <div className="inset">
          <span className="label">Por qué hoy</span>
          <p className="body">{plan.why}</p>
        </div>
      )}
      <div className="row" style={{ gap: 10 }}>
        <Link href="/plan" className="btn">Ver la semana</Link>
        <Link href="/entrenador" className="btn secondary">Cambiar entreno</Link>
      </div>
    </section>
  );
}

/** La zapatilla que recomienda el entrenador para esta sesión. */
function ShoeLine({ name }: { name: string }) {
  return (
    <div className="row small" style={{ gap: 8, color: "var(--muted)" }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 17h18v-2.5c0-1.2-.9-2.2-2.1-2.4l-4.4-.7-3.2-4.2A1.5 1.5 0 0 0 10.1 6.6L9 9 6.5 7.5 3 10z" /><path d="M3 17v2h18v-2" />
      </svg>
      <span>Zapatillas: <b style={{ color: "var(--ink)" }}>{name}</b></span>
    </div>
  );
}
