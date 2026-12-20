import { FAMILY_LABEL, trainingPhase, workoutById } from "@/lib/coach/workouts";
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
import { DAY_SHORT, daysBetween, greeting, localDate, longDate, shortDate, weekStart } from "@/lib/dates";
import { hoursMin, km } from "@/lib/format";
import { getProfile, getWeek, weekStats } from "@/lib/queries";
import { SPORT_LABEL, type Activity, type PlannedWorkout } from "@/lib/types";
import ReadinessCard from "@/components/ReadinessCard";
import WorkoutSteps from "@/components/WorkoutSteps";
import { watchInfo } from "@/lib/watch";
import { heatForPlans, getWellness } from "@/lib/insights";
import { computeReadiness } from "@/lib/readiness";
import { getCheckin, getEvents, pickNextEvent } from "@/lib/kvdata";
import { activityStreak, type StreakBase } from "@/lib/streak";
import { kvGet, kvSet } from "@/lib/db";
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
  let streakBase = await kvGet<StreakBase>("streak_base").catch(() => null);
  // Racha que traían de Strava (una sola vez, en las apps de Gabriel y Jaime; semana del 14-dic-2026)
  if (!streakBase) {
    const seed = ({ "ru-ni-a.vercel.app": 20, "runia-jaime.vercel.app": 39 } as Record<string, number>)[process.env.VERCEL_PROJECT_PRODUCTION_URL || ""];
    if (seed) {
      streakBase = { weeks: seed, week: "2026-12-14" };
      await kvSet("streak_base", streakBase).catch(() => null);
    }
  }
  const { data: actDates } = await db().from("activities").select("local_date").gte("local_date", streakBase?.week && streakBase.week > addDays(ws, -400) ? streakBase.week : addDays(ws, -400));
  if (!onboarded) redirect("/bienvenida");
  const nextEvent = pickNextEvent(events, today);
  const readiness = computeReadiness(wellness.filter((x) => x.date <= today), today, checkin);
  const streak = { weeks: activityStreak(((actDates || []) as { local_date: string }[]).map((r) => r.local_date), today, streakBase) };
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

  const aRace = events.filter((e) => e.priority === "A" && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const aWeeks = aRace ? Math.ceil(daysBetween(today, aRace.date) / 7) : null;
  const phase = aRace ? trainingPhase(aWeeks).fase : null;

  return (
    <>
      <main className="screen">
        <header className="between">
          <span className="small muted" style={{ fontWeight: 600 }}>{longDate(today)}</span>
          <div className="row" style={{ gap: 6 }}>
            <SyncButton />
            <ThemeToggle />
            <Link href="/perfil" className="icon-btn" aria-label="Perfil y ajustes"><IconUser /></Link>
          </div>
        </header>
        <h1 className="h1 display" style={{ fontSize: 34, marginTop: -6 }}>{greeting()}{profile.name ? `, ${profile.name}` : ""}</h1>

        <GoalBlock goal={aRace ?? nextEvent ?? null} isA={!!aRace} today={today} phase={phase}
          before={aRace && nextEvent && nextEvent.id !== aRace.id ? nextEvent : null} />

        {todayView.plans.length === 0 ? (
          <section className="stack-md" style={{ marginTop: 8 }}>
            <span className="label" style={{ color: "var(--accent-ink)" }}>Hoy</span>
            {hasPlan ? (
              <><h2 className="h2 display" style={{ fontSize: 34 }}>Descanso</h2><p className="body muted">Hoy toca descansar.</p></>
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

        <section className="stack-md" style={{ marginTop: 10 }}>
          <div className="between" style={{ alignItems: "baseline" }}>
            <span className="row" style={{ gap: 8 }}>
              <h2 className="h3 display" style={{ fontSize: 24 }}>Esta semana</h2>
              {streak.weeks > 0 && (
                <span className="chip yellow" title="Semanas seguidas con al menos un entreno" style={{ gap: 4 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.6 3.2 2.6 5 4.3 6.9C18 10.8 19 12.7 19 15a7 7 0 0 1-14 0c0-2.4 1.1-4.3 2.7-5.6-.1 1.6.5 3 1.8 3.8C9.2 9.5 10.3 5.4 12 2z" /></svg>
                  {streak.weeks} sem
                </span>
              )}
            </span>
            <Link href="/plan" className="small" style={{ fontWeight: 700 }}>Ver plan</Link>
          </div>
          <div className="between" style={{ alignItems: "flex-end" }}>
            <div className="row" style={{ gap: 4, alignItems: "baseline" }}>
              <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 0.9 }}>{km(stats.runKm * 1000)}</span>
              <span className="small muted" style={{ fontWeight: 600 }}>{stats.plannedKm > 0 ? `/ ${Math.round(stats.plannedKm)} ` : ""}km corriendo</span>
            </div>
            <div className="stack" style={{ gap: 1, alignItems: "flex-end" }}>
              <b style={{ fontSize: 15 }}>{stats.done}{stats.plannedSessions > 0 ? ` / ${stats.plannedSessions}` : ""}</b>
              <span className="xs muted">actividades</span>
              <b style={{ fontSize: 15, marginTop: 4 }}>{hoursMin(stats.totalSeconds)}</b>
              <span className="xs muted">en total</span>
            </div>
          </div>
          {stats.plannedKm > 0 && (
            <div className="progress"><div style={{ width: `${Math.min(100, (stats.runKm / stats.plannedKm) * 100)}%` }} /></div>
          )}
          <WeekBars days={days} today={today} />
          <div className="legend">
            {weekSports.map((k) => <span key={k}><i style={{ background: sportColor(k) }} />{SPORT_LABEL[k]}</span>)}
            <span><i style={{ background: "var(--rest)" }} />Descanso</span>
          </div>
        </section>

        <ReadinessCard r={readiness} checkin={checkin} />
      </main>
      <TabBar />
    </>
  );
}

type Goal = { id: string; name: string; date: string; priority?: string; distance?: string };
const untilText = (d: number) => (d === 0 ? "¡Hoy!" : d === 1 ? "mañana" : d <= 14 ? `${d} días` : `${Math.ceil(d / 7)} semanas`);

/** El objetivo: la carrera A (o la próxima, si no hay A) con su cuenta atrás y la fase. Sin carreras, un enlace para añadirla. */
function GoalBlock({ goal, isA, today, phase, before }: { goal: Goal | null; isA: boolean; today: string; phase: string | null; before: Goal | null }) {
  if (!goal) {
    return <Link href="/perfil" className="small" style={{ fontWeight: 700 }}>Añade tu próxima carrera para que el plan vaya hacia ella →</Link>;
  }
  const days = daysBetween(today, goal.date);
  const n = days <= 14 ? days : Math.ceil(days / 7);
  const unit = days === 0 ? "" : days <= 14 ? (days === 1 ? "día" : "días") : "semanas";
  return (
    <section className="card" style={{ gap: 12, marginTop: 4 }}>
      <div className="between" style={{ alignItems: "flex-start", gap: 12 }}>
        <div className="stack" style={{ gap: 3, minWidth: 0 }}>
          <span className="label" style={{ color: "var(--accent-ink)" }}>{isA ? "Tu objetivo" : "Próxima carrera"}</span>
          <b style={{ fontSize: 20, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{goal.name}</b>
          <span className="small muted">{shortDate(goal.date)}{goal.distance ? ` · ${goal.distance}` : ""}{phase ? ` · Fase ${PHASES.find((p) => p.key === phase)?.label.toLowerCase() || "puesta a punto"}` : ""}</span>
        </div>
        <div className="stack" style={{ alignItems: "flex-end", gap: 0, flex: "none" }}>
          <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1, color: "var(--accent-ink)" }}>{days === 0 ? "¡Hoy!" : n}</span>
          {unit && <span className="xs muted" style={{ fontWeight: 600 }}>{unit}</span>}
        </div>
      </div>
      {phase && <PhaseBar current={phase} />}
      {before && (
        <span className="xs muted">Antes: <b style={{ color: "var(--ink)" }}>{before.name}</b> · {shortDate(before.date)} · {untilText(daysBetween(today, before.date))}</span>
      )}
    </section>
  );
}

const PHASES = [
  { key: "base", label: "Base", w: 7 },
  { key: "desarrollo", label: "Desarrollo", w: 8 },
  { key: "especifico", label: "Específico", w: 6 },
  { key: "afinamiento", label: "", w: 2 },
] as const;

/** Barra de fases hasta la carrera A. */
function PhaseBar({ current }: { current: string }) {
  const idx = PHASES.findIndex((p) => p.key === current);
  const cols = PHASES.map((p) => `${p.w}fr`).join(" ");
  return (
    <div className="stack" style={{ gap: 6 }} aria-label={`Fase: ${PHASES[idx]?.label || "puesta a punto"}`}>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4 }}>
        {PHASES.map((p, i) => (
          <span key={p.key} style={{ height: 6, borderRadius: 3, background: i <= idx ? "var(--accent)" : "var(--track)", opacity: i < idx ? 0.45 : 1 }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4 }}>
        {PHASES.map((p, i) => (
          <span key={p.key} className="xs" style={{ fontWeight: i === idx ? 800 : 500, color: i === idx ? "var(--accent-ink)" : "var(--muted)" }}>
            {i === 3 && idx === 3 ? "Puesta a punto" : p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** La semana en barras: altura según los minutos (hechos o previstos), color por deporte. */
function WeekBars({ days, today }: { days: import("@/lib/queries").DayView[]; today: string }) {
  const H = 64;
  const vals = days.map((d) => {
    const acts = d.activities;
    const plans = d.plans.filter((p) => p.sport !== "descanso");
    const done = acts.length > 0;
    const sport = (done ? acts[0].sport : plans[0]?.sport) || null;
    const min = done
      ? acts.reduce((s, a) => s + Number(a.duration_s || 0), 0) / 60
      : plans.reduce((s, p) => { const t = (p.target || {}) as { duracion_min?: number; distancia_km?: number }; return s + (t.duracion_min || (t.distancia_km ? t.distancia_km * 6 : 45)); }, 0);
    const runKm = (done ? acts : []).filter((a) => a.sport === "running").reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
    const planKm = plans.filter((p) => p.sport === "running").reduce((s, p) => s + Number((p.target as { distancia_km?: number } | null)?.distancia_km || 0), 0);
    const label = !sport ? "" : sport === "running" ? `${km((done ? runKm : planKm) * 1000)} km` : `${Math.round(min)}′`;
    return { d, done, sport, min, label, isToday: d.date === today, future: d.date > today };
  });
  const max = Math.max(60, ...vals.map((v) => v.min));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 8 }}>
      {vals.map((v, i) => {
        const h = v.sport ? Math.max(10, Math.round((v.min / max) * H)) : 8;
        const col = v.sport ? sportColor(v.sport) : "var(--rest)";
        const style: React.CSSProperties = !v.sport
          ? { background: "var(--track)" }
          : v.done
            ? { background: col }
            : v.isToday
              ? { border: `2px dashed ${col}` }
              : { border: `2px solid ${col}`, opacity: v.future ? 0.7 : 0.4 };
        return (
          <div key={v.d.date} style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 6, height: H + 38 }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: "var(--muted)", whiteSpace: "nowrap" }}>{v.label}</span>
            <span style={{ width: "100%", height: h, borderRadius: 8, boxSizing: "border-box", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: 3, ...style }}>
              {v.done && v.sport && h >= 22 && <IconCheck color="#fff" />}
            </span>
            <span style={{ fontSize: 12, fontWeight: v.isToday ? 800 : 600, color: v.isToday ? "var(--on-yellow)" : "var(--muted)", background: v.isToday ? "var(--yellow)" : undefined, borderRadius: 10, minWidth: 22, height: 20, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{DAY_SHORT[i]}</span>
          </div>
        );
      })}
    </div>
  );
}

function TodayCard({ plan, activities, heat, watch }: { plan: PlannedWorkout; activities: Activity[]; heat?: HeatAdvice; watch?: { id: string; sentAt: string | null; failed?: boolean } | null }) {
  const t = (plan.target || {}) as { distancia_km?: number; duracion_min?: number; ritmo?: string; zona?: string; pasos?: never[]; zapatilla?: string; tipo?: string };
  const done = plan.status === "done" || activities.some((a) => a.id === plan.activity_id);
  const w = workoutById(t.tipo);
  const big = t.distancia_km ? { v: String(t.distancia_km).replace(".", ","), u: "km" } : t.duracion_min ? { v: String(t.duracion_min), u: "min" } : null;
  const facts: [string, string][] = [];
  if (t.distancia_km && t.duracion_min) facts.push(["Duración", `~${t.duracion_min} min`]);
  if (t.ritmo) facts.push(["Ritmo", t.ritmo]);
  if (t.zona) facts.push(["Intensidad", t.zona]);
  return (
    <section className="stack-md" style={{ gap: 12, marginTop: 8 }}>
      <div className="between">
        <span className="label" style={{ color: "var(--accent-ink)" }}>
          {plan.slot === "manana" ? "Hoy por la mañana" : plan.slot === "tarde" ? "Hoy por la tarde" : "Hoy"} · {SPORT_LABEL[plan.sport] ?? plan.sport}
        </span>
        {done && <span className="chip padel">Hecho ✓</span>}
      </div>
      <h2 className="h2 display" style={{ fontSize: 38, lineHeight: 1 }}>{plan.title}</h2>
      {w && <span className="chip descanso" style={{ color: "var(--body)" }}>{FAMILY_LABEL[w.familia]} · {w.nombre}</span>}
      {(big || facts.length > 0) && (
        <div className="row" style={{ gap: 20, alignItems: "flex-end" }}>
          {big && (
            <div className="row" style={{ gap: 4, alignItems: "baseline", flex: "none" }}>
              <span style={{ fontSize: 68, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 0.85, color: "var(--accent)" }}>{big.v}</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: "var(--muted)" }}>{big.u}</span>
            </div>
          )}
          {facts.length > 0 && (
            <div className="stack" style={{ gap: 0, flex: 1, minWidth: 0 }}>
              {facts.map(([k, v], i) => (
                <div key={k} className="between" style={{ padding: "8px 0", borderBottom: i < facts.length - 1 ? "1px solid var(--border)" : undefined, alignItems: "baseline" }}>
                  <span className="small muted">{k}</span>
                  <b style={{ fontSize: 15, textAlign: "right" }}>{v}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {!done && <WorkoutSteps steps={t.pasos} watch={watch} />}
      {plan.details && <p className="body" style={{ color: "var(--ink)", fontSize: 15 }}>{plan.details}</p>}
      {!done && heat?.text && <div className="note">{heat.text}</div>}
      {plan.why && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="label" style={{ color: "var(--accent-ink)" }}>Por qué hoy</span>
          <p className="body">{plan.why}</p>
        </div>
      )}
      {t.zapatilla && <ShoeLine name={t.zapatilla} />}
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
      <span>Con las <b style={{ color: "var(--ink)" }}>{name}</b></span>
    </div>
  );
}
