import Link from "next/link";
import TabBar from "@/components/TabBar";
import BackButton from "@/components/BackButton";
import HelpLink from "@/components/HelpLink";
import GoalChart, { WeekKm } from "@/components/GoalChart";
import PhaseBar from "@/components/PhaseBar";
import { trainingPhase } from "@/lib/coach/workouts";
import { daysBetween, localDate, shortDate } from "@/lib/dates";
import { goalProgress, weeksLeft } from "@/lib/goal";
import { hybridFormat } from "@/lib/hybrid-race";
import { getEvents, pickNextEvent } from "@/lib/kvdata";
import { clockText } from "@/lib/predict";

export const dynamic = "force-dynamic";

const num = (n: number, d = 1) => n.toFixed(d).replace(".", ",").replace(/,0$/, "");

/** El camino hacia una carrera: cómo ha cambiado la estimación y qué entrenamiento hay detrás. */
export default async function Objetivo({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const today = localDate();
  const [{ id }, all] = await Promise.all([searchParams, getEvents()]);
  const events = all.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const ev = events.find((e) => e.id === id) ?? pickNextEvent(events, today);
  if (!ev) {
    return (
      <>
        <main className="screen">
          <header className="between"><BackButton fallback="/" /></header>
          <h1 className="h1 display">Objetivo</h1>
          <p className="body">Añade una carrera en Perfil para seguir su preparación.</p>
          <Link href="/perfil" className="btn" style={{ alignSelf: "flex-start" }}>Añadir carrera</Link>
        </main>
        <TabBar />
      </>
    );
  }

  const g = await goalProgress(ev, today);
  const days = daysBetween(today, ev.date), weeks = weeksLeft(ev.date, today);
  const now = g.points.at(-1);
  const gap = now && g.target ? Math.round(now.value) - g.target : null;
  const per = g.kind === "ritmo" ? " /km" : "";
  const km = (g.meters ?? 0) / 1000;
  const phase = ev.priority === "A" ? trainingPhase(weeks, !!hybridFormat(ev.distance, ev.name)).fase : null;
  const full = g.weeks.slice(0, -1).slice(-4); // las 4 últimas semanas completas
  const avg = full.length ? full.reduce((s, w) => s + w.km, 0) / full.length : null;
  const pct = g.sessions.planned ? Math.round((g.sessions.done / g.sessions.planned) * 100) : null;

  const rows: [string, string, string?][] = [
    ...(g.kind === "tiempo" && g.target ? [["Ritmo objetivo", `${clockText(g.target / km)} /km`] as [string, string]] : []),
    ...(g.kind === "tiempo" && now ? [["Ritmo estimado hoy", `${clockText(now.value / km)} /km`] as [string, string]] : []),
    ...(pct != null && g.sessions.planned >= 5 ? [["Sesiones completadas", `${pct} %`, `${g.sessions.done} de ${g.sessions.planned}`] as [string, string, string]] : []),
    ...(g.quality ? [["Sesiones de calidad", String(g.quality), "Series, umbral, cuestas y ritmo de carrera"] as [string, string, string]] : []),
    ...(g.longestKm ? [["Tirada más larga", `${num(g.longestKm)} km`, g.longestDate ? shortDate(g.longestDate) : undefined] as [string, string, string?]] : []),
  ];
  const others = events.filter((e) => e.id !== ev.id);

  return (
    <>
      <main className="screen">
        <header className="between"><BackButton fallback="/" /></header>
        <div className="between" style={{ alignItems: "flex-start", gap: 12 }}>
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <h1 className="h1 display">{ev.name}</h1>
            <span className="small muted">{shortDate(ev.date)}{ev.distance ? ` · ${ev.distance}` : ""}</span>
          </div>
          <div className="stack" style={{ alignItems: "flex-end", gap: 0, flex: "none" }}>
            <span className="num-lg" style={{ color: "var(--accent-ink)" }}>{days === 0 ? "¡Hoy!" : days <= 14 ? days : weeks}</span>
            {days > 0 && <span className="xs muted" style={{ fontWeight: 600 }}>{days === 1 ? "día" : days <= 14 ? "días" : "semanas"}</span>}
          </div>
        </div>
        {phase && <PhaseBar current={phase} />}

        {now ? (
          <section className="stack" style={{ gap: 16, marginTop: 8 }}>
            <div className="stack" style={{ gap: 8 }}>
              <span className="label">{g.kind === "ritmo" ? "Ritmo estimado de los tramos" : "Tiempo estimado hoy"}</span>
              <div className="between" style={{ alignItems: "flex-end" }}>
                <span className="num-hero" style={{ color: "var(--accent)" }}>{clockText(now.value)}{per && <span className="unit-lg">{per}</span>}</span>
                <HelpLink href={`/plan/estimacion?id=${encodeURIComponent(ev.id)}`} label="Cómo se calcula la estimación" />
              </div>
              {gap != null && g.target && (
                <span className="small" style={{ fontWeight: 600 }}>{gap > 0 ? `A ${clockText(gap)} del objetivo (${clockText(g.target)})` : `Objetivo de ${clockText(g.target)} al alcance`}</span>
              )}
            </div>
            {g.points.length > 2 && <GoalChart points={g.points} target={g.target} race={ev.date} unit={per.trim()} />}
            {!g.target && g.kind === "tiempo" && <Link href="/perfil" className="small" style={{ fontWeight: 700 }}>Añadir un tiempo objetivo&nbsp;→</Link>}
          </section>
        ) : g.kind ? (
          <p className="body">La estimación aparecerá cuando haya varias carreras a pie registradas.</p>
        ) : null}

        {rows.length > 0 && (
          <section className="stack" style={{ gap: 0, marginTop: 10 }}>
            <h2 className="h2 display" style={{ marginBottom: 6 }}>Preparación</h2>
            {rows.map(([k, v, d], i) => (
              <div key={k} className="between" style={{ padding: "12px 0", gap: 12, borderTop: i ? "1px solid var(--border)" : undefined }}>
                <span className="stack" style={{ gap: 2 }}><span className="body">{k}</span>{d && <span className="xs muted">{d}</span>}</span>
                <b className="num-md" style={{ flex: "none" }}>{v}</b>
              </div>
            ))}
          </section>
        )}

        {g.totalKm > 0 && g.weeks.length > 1 && (
          <section className="stack" style={{ gap: 12, marginTop: 10 }}>
            <div className="stack" style={{ gap: 2 }}>
              <h2 className="h2 display">Kilómetros por semana</h2>
              <span className="small muted">{Math.round(g.totalKm)} km en total{avg != null ? ` · media reciente: ${Math.round(avg)} km` : ""}</span>
            </div>
            <WeekKm weeks={g.weeks} />
          </section>
        )}

        {others.length > 0 && (
          <section className="stack" style={{ gap: 0, marginTop: 10 }}>
            <h2 className="h2 display" style={{ marginBottom: 6 }}>Otras carreras</h2>
            {others.map((e, i) => (
              <Link key={e.id} href={`/objetivo?id=${encodeURIComponent(e.id)}`} className="between" style={{ padding: "12px 0", gap: 12, color: "var(--ink)", borderTop: i ? "1px solid var(--border)" : undefined }}>
                <span className="stack" style={{ gap: 2 }}><b className="h4">{e.name}</b><span className="xs muted">{shortDate(e.date)}{e.distance ? ` · ${e.distance}` : ""}</span></span>
                <span aria-hidden="true" className="muted">→</span>
              </Link>
            ))}
          </section>
        )}
      </main>
      <TabBar />
    </>
  );
}
