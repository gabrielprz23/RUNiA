import TabBar from "@/components/TabBar";
import BackButton from "@/components/BackButton";
import { localDate } from "@/lib/dates";
import { getEvents, pickNextEvent } from "@/lib/kvdata";
import { estimateRace } from "@/lib/race-estimate";
import { clockText } from "@/lib/predict";

export const dynamic = "force-dynamic";

const pct = (x: number) => `${Math.round(x * 100)} %`;

export default async function Estimacion() {
  const next = pickNextEvent(await getEvents(), localDate());
  const p = next ? await estimateRace(next).catch(() => null) : null;
  const total = p?.sources.reduce((s, x) => s + x.weight, 0) ?? 1;
  const watch = p?.sources.some((s) => s.key === "reloj");
  return (
    <>
      <main className="screen">
        <header className="between"><BackButton fallback="/plan" /></header>
        <div className="stack" style={{ gap: 4 }}>
          <h1 className="h1 display">Estimación de carrera</h1>
          {next && <span className="small muted">{next.name} · {next.distance}</span>}
        </div>
        {p ? (
          <>
            <div className="stack" style={{ gap: 6 }}>
              <span className="num-hero" style={{ color: "var(--accent)" }}>{clockText(p.seconds)}</span>
              <span className="small muted">Entre {clockText(p.low)} y {clockText(p.high)} · {clockText(p.seconds / (p.meters / 1000))} /km</span>
            </div>

            <section className="stack" style={{ gap: 0, marginTop: 8 }}>
              <h2 className="h2 display" style={{ marginBottom: 6 }}>De dónde sale</h2>
              {p.sources.map((s, i) => (
                <div key={s.key} className="stack" style={{ gap: 6, padding: "12px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
                  <div className="between" style={{ alignItems: "baseline", gap: 12 }}>
                    <b className="h4">{s.label}</b>
                    <b className="num-md">{clockText(s.seconds)}</b>
                  </div>
                  <div className="between" style={{ gap: 12 }}>
                    <span className="small muted">{s.detail}</span>
                    <span className="xs muted" style={{ flex: "none" }}>pesa {pct(s.weight / total)}</span>
                  </div>
                  <div className="progress" style={{ height: 4 }}><div style={{ width: `${(s.weight / total) * 100}%` }} /></div>
                </div>
              ))}
            </section>
          </>
        ) : (
          <p className="body">{next ? "Todavía no se puede calcular para esta prueba. Son necesarias varias carreras a pie registradas y una distancia de asfalto (de 3 km a maratón)." : "Añade una carrera en Perfil para ver su estimación."}</p>
        )}

        <section className="stack" style={{ gap: 10, marginTop: 8 }}>
          <h2 className="h2 display">Cómo se calcula</h2>
          <p className="body">Se combinan hasta tres fuentes. La que más pesa es la carrera o el esfuerzo máximo más reciente, porque refleja un resultado real. La completan los entrenos exigentes, a partir de la relación entre ritmo y frecuencia cardiaca, y el VO2máx que estima el reloj.</p>
          <p className="body">
            Las fuentes basadas en el pulso suelen ser optimistas, en un grado distinto en cada persona. Por eso se corrigen comparando lo que indicaban los entrenos previos a cada carrera con el tiempo conseguido.
            {p ? ` Corrección actual: −${pct(1 - p.calibration.factor)}${p.calibration.races ? `, obtenida de ${p.calibration.races} ${p.calibration.races === 1 ? "carrera" : "carreras"}` : ", valor general hasta que haya carreras propias"}.` : ""}
          </p>
          <p className="body">
            En distancias largas se añade tiempo si el volumen de carrera es bajo para esa distancia.
            {p ? ` Ahora: ${Math.round(p.kmWeek)} km por semana y tirada más larga de ${Math.round(p.longestKm)} km${p.volumePenalty > 0.005 ? `, lo que añade un ${(p.volumePenalty * 100).toFixed(0)} %` : ", sin ajuste para esta prueba"}.` : ""}
          </p>
        </section>
        <section className="stack" style={{ gap: 10, marginTop: 8 }}>
          <h2 className="h2 display">Diferencia con Garmin</h2>
          <p className="body">La predicción de Garmin se basa en su estimación del VO2máx y en el historial de entrenamiento. {watch ? "Aquí ese VO2máx se utiliza corregido y con menor peso que las carreras reales, por lo que el resultado puede ser más conservador." : "Aquí tienen más peso las carreras reales, por lo que el resultado puede ser más conservador."} La conexión con Garmin no incluye su predicción, por lo que no puede mostrarse aquí.</p>
          <p className="body">La estimación se actualiza con cada entreno. No tiene en cuenta el perfil del recorrido ni el tiempo del día de la carrera.</p>
        </section>
      </main>
      <TabBar />
    </>
  );
}
