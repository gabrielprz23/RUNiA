import TabBar from "@/components/TabBar";
import BackButton from "@/components/BackButton";
import { localDate } from "@/lib/dates";
import { getEvents, pickNextEvent } from "@/lib/kvdata";
import { estimateHybrid, estimateRace } from "@/lib/race-estimate";
import type { HybridEstimate } from "@/lib/race-estimate";
import { clockText } from "@/lib/predict";

export const dynamic = "force-dynamic";

const pct = (x: number) => `${Math.round(x * 100)} %`;

export default async function Estimacion({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [{ id }, events] = await Promise.all([searchParams, getEvents()]);
  const next = events.find((e) => e.id === id) ?? pickNextEvent(events, localDate());
  const p = next ? await estimateRace(next).catch(() => null) : null;
  const h = next && !p ? await estimateHybrid(next).catch(() => null) : null;
  if (next && h) return <HybridPage name={next.name} h={h} />;
  const total = p?.sources.reduce((s, x) => s + x.weight, 0) ?? 1;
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
        <p className="xs muted" style={{ margin: 0, lineHeight: 1.5 }}>
          Se actualiza con cada entreno y no tiene en cuenta el perfil del recorrido ni el tiempo del día de la carrera. Puede no coincidir con la predicción de tu reloj, porque cada una se calcula de forma distinta.
        </p>
      </main>
      <TabBar />
    </>
  );
}

/** Competición híbrida: ritmo de los tramos en lugar de un tiempo final. */
function HybridPage({ name, h }: { name: string; h: HybridEstimate }) {
  const mid = (h.fast + h.slow) / 2;
  const totalKm = h.format.total / 1000;
  const rows: [string, string][] = [
    ["Tramos de la prueba", h.format.label],
    ["Tiempo por tramo", `${clockText((h.fast * h.format.m) / 1000)}–${clockText((h.slow * h.format.m) / 1000)}`],
    ["Total corriendo", `${clockText(h.fast * totalKm)}–${clockText(h.slow * totalKm)}`],
    ...(h.box ? [["Tus tramos en el box", `${clockText(h.box.pace)} /km`] as [string, string]] : []),
  ];
  return (
    <>
      <main className="screen">
        <header className="between"><BackButton fallback="/plan" /></header>
        <div className="stack" style={{ gap: 4 }}>
          <h1 className="h1 display">Ritmo de carrera</h1>
          <span className="small muted">{name}</span>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <span className="num-hero" style={{ color: "var(--accent)" }}>{clockText(mid)} <span className="unit-lg">/km</span></span>
          <span className="small muted">Entre {clockText(h.fast)} y {clockText(h.slow)} /km</span>
        </div>
        <div className="stack" style={{ gap: 0 }}>
          {rows.map(([k, v], i) => (
            <div key={k} className="between" style={{ padding: "12px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <span className="small muted">{k}</span><b className="val">{v}</b>
            </div>
          ))}
        </div>
        <section className="stack" style={{ gap: 10, marginTop: 8 }}>
          <h2 className="h2 display">Cómo se calcula</h2>
          <p className="body">Se parte del ritmo que se podría sostener corriendo de forma continua en un esfuerzo parecido, según las carreras y los entrenos registrados. A ese ritmo se le añade un margen de hasta un 8 % por la fatiga de las estaciones.</p>
          {h.box && <p className="body">El ritmo en el box es la mediana de los tramos de carrera de {h.box.sessions} sesiones de los últimos 90 días. Sirve de referencia de cómo se corre con fatiga.</p>}
        </section>
        <p className="xs muted" style={{ margin: 0, lineHeight: 1.5 }}>Es un ritmo orientativo y se actualiza con cada entreno. No se estima el tiempo final de la prueba, porque depende de las estaciones.</p>
      </main>
      <TabBar />
    </>
  );
}
