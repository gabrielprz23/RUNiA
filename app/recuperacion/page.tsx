import TabBar from "@/components/TabBar";
import TrendChart from "@/components/TrendChart";
import LoadChart from "@/components/LoadChart";
import ReadinessCard from "@/components/ReadinessCard";
import { addDays, localDate } from "@/lib/dates";
import { getLoads, getReadiness, getWellness } from "@/lib/insights";
import { getCheckin } from "@/lib/kvdata";
import type { Wellness } from "@/lib/types";

export const dynamic = "force-dynamic";

function band(values: (number | null)[]): [number, number] | null {
  const v = values.filter((x): x is number => x != null);
  if (v.length < 7) return null;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
  return [m - sd, m + sd];
}

export default async function Recuperacion() {
  const today = localDate();
  const wellness = await getWellness(45);
  const [readiness, checkin, { loads, ramp }] = await Promise.all([getReadiness(today, wellness), getCheckin(today), getLoads(8, wellness)]);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const by = new Map(wellness.map((w) => [w.date, w]));
  const series = (f: (w: Wellness) => number | null) => days.map((d) => ({ date: d, value: by.has(d) ? f(by.get(d)!) : null }));
  const sleep = series((w) => (w.sleep_seconds ? w.sleep_seconds / 3600 : null));
  const hrv = series((w) => w.hrv_last_night);
  const rhr = series((w) => w.resting_hr);
  const bb = series((w) => w.body_battery_high);
  const prev = (s: { value: number | null }[]) => s.slice(0, -1).map((p) => p.value);

  return (
    <>
      <main className="screen">
        <header className="between" style={{ alignItems: "baseline" }}>
          <h1 className="h1 display" style={{ fontSize: 34 }}>Recuperación</h1>
        </header>

        <ReadinessCard r={readiness} checkin={checkin} header={false} />

        <section className="stack-md" style={{ gap: 22, marginTop: 14 }}>
          <h2 className="h3 display" style={{ fontSize: 24 }}>Últimos 30 días</h2>
          <TrendChart title="Sueño" unit="h" color="var(--ink)" points={sleep} band={band(prev(sleep))} fmt="1dec" />
          <TrendChart title="VFC por la noche" unit="ms" color="var(--accent)" points={hrv} band={band(prev(hrv))} />
          <TrendChart title="FC en reposo" unit="ppm" color="var(--hybrid)" points={rhr} band={band(prev(rhr))} />
          <TrendChart title="Body Battery (máximo del día)" unit="" color="var(--ok)" points={bb} band={band(prev(bb))} />
        </section>

        <section className="stack-md" style={{ marginTop: 14 }}>
          <div className="stack" style={{ gap: 2 }}>
            <h2 className="h3 display" style={{ fontSize: 24 }}>Carga semanal</h2>
            <span className="xs muted">Duración × intensidad de todo lo que entrenas.</span>
          </div>
          <LoadChart loads={loads} />
          {ramp.message && <div className="note">{ramp.message}</div>}
        </section>

        <details className="card tight">
          <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>¿Qué significa cada dato?</summary>
          <div className="stack-md" style={{ marginTop: 10, gap: 12 }}>
            <p className="body small"><b>VFC (variabilidad de la frecuencia cardiaca):</b> cuánto varía el tiempo entre latido y latido mientras duermes. Más alta de lo normal en ti = cuerpo recuperado; más baja = cansancio, estrés, poco sueño o algo de enfermedad. Lo que importa es compararla con tu propia media, no con la de otros.</p>
            <p className="body small"><b>FC en reposo:</b> tus pulsaciones más bajas del día. Si sube 3-5 ppm sobre tu media, suele ser fatiga acumulada, mal descanso o que estás incubando algo.</p>
            <p className="body small"><b>Sueño:</b> horas dormidas y la nota de Garmin. Por debajo de 6 h varias noches seguidas se nota en el rendimiento.</p>
            <p className="body small"><b>Body Battery:</b> una estimación de Garmin de tu energía (0-100) a partir del pulso, la VFC y la actividad. Úsalo como pista, no como verdad.</p>
            <p className="body small"><b>Carga semanal:</b> suma lo que has entrenado teniendo en cuenta duración e intensidad (por pulso). Subir más de un 30% de golpe sobre tu media es cuando suelen llegar las lesiones.</p>
            <p className="body small"><b>La franja sombreada</b> de cada gráfica es lo normal en ti en los últimos días: fuera de ella es cuando hay que fijarse.</p>
          </div>
        </details>
      </main>
      <TabBar />
    </>
  );
}
