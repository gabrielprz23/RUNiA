import { IconNext } from "@/components/icons";
import { currentAccount } from "@/lib/user";
import { isOldCopy } from "@/lib/multi/moved";
import { foldRaceDay, partOf } from "@/lib/race-day";
import { trainingPhase } from "@/lib/coach/workouts";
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
import { hoursMin, km, pace } from "@/lib/format";
import { getProfile, getWeek, weekStats } from "@/lib/queries";
import { SPORT_LABEL, type Activity, type PlannedWorkout } from "@/lib/types";
import { ReadinessSummary } from "@/components/ReadinessCard";
import { WorkoutGraph } from "@/components/WorkoutSteps";
import SendToWatch from "@/components/SendToWatch";
import { cleanBlocks } from "@/lib/strength";
import { kmText, minText, workoutSize } from "@/lib/workout-size";
import { needsBoard } from "@/lib/coach/board-wait";
import { watchInfo } from "@/lib/watch";
import { heatForPlans, getWellness } from "@/lib/insights";
import { computeReadiness } from "@/lib/readiness";
import { getBoards, getCheckin, getEvents, pickNextEvent } from "@/lib/kvdata";
import { activityStreak, type StreakBase } from "@/lib/streak";
import { kvGet, kvSet } from "@/lib/db";
import { addDays } from "@/lib/dates";
import { wrappedSeason, wrappedYears } from "@/lib/wrapped/build";
import "@/components/wrapped/wrapped.css";
import type { HeatAdvice } from "@/lib/weather";

export const dynamic = "force-dynamic";

export default async function Hoy() {
  const today = localDate();
  const ws = weekStart(today);
  // Todo a la vez (antes iba una cosa detrás de otra)
  const season = wrappedSeason(today);
  const [onboarded, watchFor, days, profile, wellness, checkin, histRes, events, yearsReady] = await Promise.all([
    isOnboarded(),
    watchInfo(),
    getWeek(ws),
    getProfile(),
    getWellness(45),
    getCheckin(today),
    db().from("planned_workouts").select("date,sport,status,activity_id").gte("date", addDays(ws, -70)).lte("date", today),
    getEvents(),
    season ? wrappedYears(today).catch(() => [] as string[]) : Promise.resolve([] as string[]),
  ]);
  let streakBase = await kvGet<StreakBase>("streak_base").catch(() => null);
  // Racha que traían de Strava (una sola vez, semana del 14-dic-2026)
  if (!streakBase) {
    const seed = isOldCopy() ? ({ "runia-jaime.vercel.app": 39 } as Record<string, number>)[process.env.VERCEL_PROJECT_PRODUCTION_URL || ""] : (await currentAccount()).rol === "dueno" ? 20 : 0;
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
  const [heat, boards] = await Promise.all([heatForPlans(todayView.plans), getBoards(todayView.activities.map((x) => x.id))]);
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
  const phase = aRace ? trainingPhase(aWeeks).fase : null; // las fases son las mismas en carrera y en híbrida

  // «Ver entreno»: si queda algo por hacer hoy, al plan; si ya está todo hecho, directo al análisis de la última actividad
  const pending = todayView.plans.some((p) => p.sport !== "descanso" && !p.activity_id && (p.status === "planned" || p.status === "changed"));
  const doneToday = todayView.activities.filter((a) => todayView.plans.some((p) => p.activity_id === a.id)).sort((a, b) => String(b.start_time).localeCompare(String(a.start_time)))[0];
  const todayHref = !pending && doneToday ? `/actividades/${doneToday.id}` : "/plan#hoy";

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
        {isOldCopy() && (
          <Link href="/mudanza" className="card between" style={{ flexDirection: "row", alignItems: "center", color: "var(--ink)" }}>
            <span className="stack" style={{ gap: 2 }}><b>Trasladar mi cuenta</b><span className="small muted">Nueva dirección de la app</span></span><IconNext />
          </Link>
        )}
        <h1 className="h1 display" style={{ marginTop: -6 }}>{greeting()}{profile.name ? `, ${profile.name}` : ""}</h1>

        {season && yearsReady.includes(season) && (
          <Link href="/tu-ano" className="year-card"><b className="h4">Tu año {season}</b><span className="small" style={{ fontWeight: 700 }}>Ver</span></Link>
        )}

        <GoalBlock goal={aRace ?? nextEvent ?? null} isA={!!aRace} today={today} phase={phase}
          before={aRace && nextEvent && nextEvent.id !== aRace.id ? nextEvent : null} />

        <section className="stack-md" style={{ marginTop: 10 }}>
          <div className="between" style={{ alignItems: "baseline" }}>
            <span className="row" style={{ gap: 8 }}>
              <h2 className="h2 display">Esta semana</h2>
              {streak.weeks > 0 && (
                <span className="streak" title="Semanas seguidas con al menos un entreno">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.6 3.2 2.6 5 4.3 6.9C18 10.8 19 12.7 19 15a7 7 0 0 1-14 0c0-2.4 1.1-4.3 2.7-5.6-.1 1.6.5 3 1.8 3.8C9.2 9.5 10.3 5.4 12 2z" /></svg>
                  {streak.weeks} sem
                </span>
              )}
            </span>
            <Link href="/plan" className="small" style={{ fontWeight: 700 }}>Ver plan</Link>
          </div>
          <div className="between" style={{ alignItems: "flex-end" }}>
            <div className="row" style={{ gap: 4, alignItems: "baseline" }}>
              <span className="num-lg">{km(stats.runKm * 1000)}</span>
              <span className="unit">{stats.plannedKm > 0 ? `/ ${Math.round(stats.plannedKm)} ` : ""}km</span>
            </div>
            <div className="stack" style={{ gap: 1, alignItems: "flex-end" }}>
              <b className="val">{stats.done}{stats.plannedSessions > 0 ? ` / ${stats.plannedSessions}` : ""}</b>
              <span className="xs muted">actividades</span>
              <b className="val" style={{ marginTop: 4 }}>{hoursMin(stats.totalSeconds)}</b>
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

        {todayView.plans.length === 0 ? (
          <section className="stack-md" style={{ marginTop: 10 }}>
            <h2 className="h2 display">Hoy</h2>
            {hasPlan ? (
              <div className="card tight"><b className="h3">Descanso</b></div>
            ) : (
              <>
                <p className="body">Esta semana todavía no tiene plan.</p>
                <PlanButton week={ws} />
              </>
            )}
          </section>
        ) : (
          <section className="stack-md" style={{ gap: 10, marginTop: 10 }}>
            <div className="between" style={{ alignItems: "baseline" }}>
              <h2 className="h2 display">Hoy</h2>
              <Link href={todayHref} className="small" style={{ fontWeight: 700 }}>Ver entreno</Link>
            </div>
            {foldRaceDay(todayView.plans).map(({ plan: p, before, after }) => {
              const act = todayView.activities.find((x) => x.id === p.activity_id);
              return <TodaySummary key={p.id} plan={p} activity={act} heat={heat.get(p.id)} watch={watchFor(p)} extras={act ? [] : [before, after].flatMap((x) => (x && !x.activity_id ? [{ plan: x, watch: watchFor(x) }] : []))} missingBoard={!!act && needsBoard(act.sport) && !boards.has(act.id)} />;
            })}
          </section>
        )}

        <ReadinessSummary r={readiness} />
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
    return <Link href="/perfil" className="small" style={{ fontWeight: 700 }}>Añade tu próxima carrera para que el plan vaya hacia ella&nbsp;→</Link>;
  }
  const days = daysBetween(today, goal.date);
  const n = days <= 14 ? days : Math.ceil(days / 7);
  const unit = days === 0 ? "" : days <= 14 ? (days === 1 ? "día" : "días") : "semanas";
  return (
    <section className="card" style={{ gap: 12, marginTop: 4 }}>
      <div className="between" style={{ alignItems: "flex-start", gap: 12 }}>
        <div className="stack" style={{ gap: 3, minWidth: 0 }}>
          <span className="label" style={{ color: "var(--accent-ink)" }}>{isA ? "Tu objetivo" : "Próxima carrera"}</span>
          <b className="h3">{goal.name}</b>
          <span className="small muted">{shortDate(goal.date)}{goal.distance ? ` · ${goal.distance}` : ""}{phase ? ` · ${({ base: "Fase base", desarrollo: "Fase de desarrollo", especifico: "Fase específica" } as Record<string, string>)[phase] ?? "Puesta a punto"}` : ""}</span>
        </div>
        <div className="stack" style={{ alignItems: "flex-end", gap: 0, flex: "none" }}>
          <span className="num-lg" style={{ color: "var(--accent-ink)" }}>{days === 0 ? "¡Hoy!" : n}</span>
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
      : plans.reduce((s, p) => { const z = workoutSize(p.target); return s + (z.min || (z.km ? z.km * 6 : 45)); }, 0);
    const runKm = (done ? acts : []).filter((a) => a.sport === "running").reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
    const planKm = plans.filter((p) => p.sport === "running").reduce((s, p) => s + (workoutSize(p.target).km ?? 0), 0);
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
            <span className="micro muted" style={{ whiteSpace: "nowrap" }}>{v.label}</span>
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

/** El entreno de hoy de un vistazo. La explicación completa está en Plan. */
function TodaySummary({ plan, activity, heat, watch, missingBoard, extras = [] }: { extras?: { plan: PlannedWorkout; watch: { id: string; sentAt: string | null; failed?: boolean } | null }[]; plan: PlannedWorkout; activity?: Activity; heat?: HeatAdvice; watch?: { id: string; sentAt: string | null; failed?: boolean } | null; missingBoard?: boolean }) {
  const t = (plan.target || {}) as { distancia_km?: number; duracion_min?: number; ritmo?: string; zona?: string; pasos?: never[] };
  const done = plan.status === "done" || !!activity;
  const rest = plan.sport === "descanso";
  const blocks = plan.sport === "fuerza" ? cleanBlocks((plan.target as { bloques?: unknown } | null)?.bloques) : null;
  const exercises = blocks?.flatMap((b) => b.ejercicios) ?? [];
  const color = rest ? "var(--rest)" : sportColor(plan.sport);
  // Hecho: lo que ha salido. Pendiente: lo que toca.
  const facts: { v: string; u: string; l: string }[] = [];
  let paceLine: string | null = null;
  if (activity) {
    if (activity.distance_m && activity.sport === "running") facts.push({ v: km(activity.distance_m), u: "km", l: "distancia" });
    if (activity.duration_s) facts.push({ v: hoursMin(Number(activity.sport === "running" ? activity.duration_s : activity.elapsed_s || activity.duration_s)), u: "", l: "tiempo" });
    if (activity.sport === "running" && activity.avg_speed) facts.push({ v: pace(activity.avg_speed), u: "/km", l: "ritmo" });
    else if (activity.avg_hr) facts.push({ v: String(activity.avg_hr), u: "ppm", l: "FC media" });
  } else {
    const size = workoutSize(plan.target), kms = plan.sport === "running" ? kmText(size) : null, mins = minText(size);
    if (kms) facts.push({ v: kms, u: "km", l: size.kmApprox ? "distancia aprox." : "distancia" });
    if (mins && !rest) facts.push({ v: mins.replace(" min", ""), u: mins.includes("min") ? "min" : "", l: "tiempo aprox." });
    const pc = String(t.ritmo ?? "").match(/\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?/)?.[0];
    // Con distancia y tiempo ya no cabe en la fila: el ritmo va en una línea debajo
    if (pc) paceLine = `${pc.replace(/\s*[-–]\s*/, "–")} /km`;
    if (exercises.length) facts.push({ v: String(exercises.length), u: "", l: "ejercicios" });
    const z = String(t.zona ?? "").match(/Z\d(?:\s*[-–]\s*Z?\d)?/i)?.[0];
    if (z && facts.length < 3) facts.push({ v: z.toUpperCase().replace(/\s/g, ""), u: "", l: "zona" });
  }
  return (
    <div className="card" style={{ gap: 14 }}>
      <div className="between" style={{ alignItems: "flex-start", gap: 12 }}>
        <Link href={activity ? `/actividades/${activity.id}` : "/plan#hoy"} className="stack" style={{ gap: 4, minWidth: 0, color: "var(--ink)" }}>
          <span className="label" style={{ color }}>
            {[plan.slot === "manana" ? "Mañana" : plan.slot === "tarde" ? "Tarde" : null, SPORT_LABEL[plan.sport] ?? plan.sport].filter(Boolean).join(" · ")}
          </span>
          <b className="h3">{plan.title}</b>
        </Link>
        {done ? <span aria-label="Hecho" style={{ width: 28, height: 28, borderRadius: 14, background: "var(--ok)", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}><IconCheck color="#fff" /></span>
          : watch ? <span style={{ flex: "none", margin: "-6px -8px 0 0" }}><SendToWatch id={watch.id} sentAt={watch.sentAt} failed={watch.failed} /></span> : null}
      </div>
      {facts.length > 0 && (
        <div className="row" style={{ gap: 22, alignItems: "flex-end", flexWrap: "wrap", rowGap: 8 }}>
          {facts.map((f, i) => (
            <div key={f.l} className="stack" style={{ gap: 2 }}>
              <span className={i ? "num-md" : "num-lg"} style={i ? undefined : { color: "var(--accent-ink)" }}>{f.v}{f.u && <span className="unit"> {f.u}</span>}</span>
              <span className="xs muted">{f.l}</span>
            </div>
          ))}
        </div>
      )}
      {!done && paceLine && <span className="small muted" style={{ marginTop: -4 }}>Ritmo <b style={{ color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{paceLine}</b></span>}
      {!done && (partOf(plan) !== "carrera" || (t.pasos?.length ?? 0) > 1) && <WorkoutGraph steps={t.pasos} />}
      {!done && extras.length > 0 && (
        <div className="stack" style={{ gap: 0 }}>
          {extras.map((x) => {
            const mins = minText(workoutSize(x.plan.target));
            return (
              <div key={x.plan.id} className="between" style={{ borderTop: "1px solid var(--border)", padding: "6px 0", minHeight: 48, flexWrap: "wrap", marginRight: -8 }}>
                <span className="small"><b>{x.plan.title}</b>{mins && <span className="muted"> · {mins}</span>}</span>
                {x.watch && <SendToWatch id={x.watch.id} sentAt={x.watch.sentAt} failed={x.watch.failed} />}
              </div>
            );
          })}
        </div>
      )}
      {!done && blocks && (
        <div className="stack" style={{ gap: 8 }}>
          <div aria-hidden="true" style={{ display: "flex", gap: 3 }}>
            {blocks.map((b, i) => <span key={i} style={{ flex: b.ejercicios.reduce((n, e) => n + (e.series ?? b.vueltas ?? 1), 0), height: 10, borderRadius: 5, background: color, opacity: /principal|fuerza|potencia/i.test(b.titulo) ? 1 : 0.4 }} />)}
          </div>
          <span className="xs muted">{blocks.map((b) => b.titulo).join(" · ")}</span>
        </div>
      )}
      {!done && heat?.text && heat.level !== "frio" && <span className="xs muted">Calor previsto: {Math.round(heat.feels)}° a las {heat.hour}:00</span>}
      {missingBoard && activity && <Link href={`/actividades/${activity.id}#pizarra`} className="small" style={{ fontWeight: 700 }}>Añadir la pizarra para el análisis</Link>}
    </div>
  );
}
