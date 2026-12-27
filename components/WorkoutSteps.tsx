import SendToWatch from "./SendToWatch";
import { normalizeSteps } from "@/lib/intervals-format";

interface Step { tipo: string; duracion?: string | null; distancia?: string | null; objetivo?: string | null; veces?: number; pasos?: Step[] }

const LABEL: Record<string, string> = {
  calentamiento: "Calentamiento", carrera: "Carrera", intervalo: "Carrera", rodaje: "Rodaje",
  recuperacion: "Recuperación", descanso: "Descanso", enfriamiento: "Enfriamiento", repetir: "Repetir",
};
const COLOR: Record<string, string> = {
  calentamiento: "var(--z2)", carrera: "var(--accent)", intervalo: "var(--accent)", rodaje: "var(--accent)",
  recuperacion: "var(--track)", descanso: "var(--track)", enfriamiento: "var(--z2)",
};

function Row({ s }: { s: Step }) {
  const t = (s.tipo || "").toLowerCase();
  return (
    <div className="row" style={{ gap: 10, alignItems: "stretch" }}>
      <span aria-hidden="true" style={{ width: 4, borderRadius: 2, background: COLOR[t] ?? "var(--accent)", flex: "none" }} />
      <div className="stack" style={{ gap: 1, padding: "4px 0" }}>
        <span className="small" style={{ fontWeight: 600 }}>
          {LABEL[t] ?? s.tipo} <span className="muted" style={{ fontWeight: 500 }}>· {s.distancia || s.duracion || "hasta pulsar vuelta"}</span>
        </span>
        {s.objetivo && <span className="xs muted">Objetivo: {s.objetivo}</span>}
      </div>
    </div>
  );
}

/** Peso de un paso para la barra (metros o, si va por tiempo, ~1 km cada 6 min). */
function weight(s: Step): number {
  const d = (s.distancia || "").toLowerCase().replace(",", ".");
  const km = d.match(/([\d.]+)\s*km/); const m = d.match(/([\d.]+)\s*m\b/);
  if (km) return parseFloat(km[1]) * 1000;
  if (m) return parseFloat(m[1]);
  const t = (s.duracion || "").toLowerCase().replace(",", ".");
  const min = t.match(/([\d.]+)\s*(min|')/); const sec = t.match(/([\d.]+)\s*(s|seg|")/);
  if (min) return (parseFloat(min[1]) / 6) * 1000;
  if (sec) return (parseFloat(sec[1]) / 360) * 1000;
  return 400;
}
function flat(steps: Step[]): Step[] {
  return steps.flatMap((s) => ((s.tipo || "").toLowerCase() === "repetir" && Array.isArray(s.pasos) ? Array.from({ length: Math.min(s.veces || 1, 30) }, () => s.pasos!).flat() : [s]));
}

const LEVEL: Record<string, number> = { calentamiento: 0.5, enfriamiento: 0.45, recuperacion: 0.28, descanso: 0.2, rodaje: 0.62, carrera: 1, intervalo: 1 };

/** La sesión de un vistazo: el ancho es lo que dura cada parte y la altura, su intensidad. */
export function WorkoutGraph({ steps, height = 56 }: { steps?: Step[] | null; height?: number }) {
  if (!Array.isArray(steps) || !steps.length) return null;
  const bars = flat(normalizeSteps(steps));
  const many = bars.length > 14;
  return (
    <div role="img" aria-label="Estructura del entreno" style={{ display: "flex", alignItems: "flex-end", gap: many ? 2 : 3, height }}>
      {bars.map((s, i) => {
        const t = (s.tipo || "").toLowerCase();
        return <span key={i} style={{ flex: weight(s), minWidth: 3, height: `${(LEVEL[t] ?? 0.7) * 100}%`, borderRadius: many ? 3 : 6, background: COLOR[t] ?? "var(--accent)" }} />;
      })}
    </div>
  );
}

/** La sesión paso a paso, tal cual se mete en Garmin Connect. Con `title`, una de las partes del día de carrera. */
export default function WorkoutSteps({ steps, watch, title }: { steps?: Step[] | null; watch?: { id: string; sentAt: string | null; failed?: boolean } | null; title?: string }) {
  if (!Array.isArray(steps) || !steps.length) return null;
  steps = normalizeSteps(steps);
  const one = title && steps.length === 1 && !steps[0].pasos ? steps[0] : null;
  if (one) return (
    <div className="inset" style={{ gap: 10 }}>
      <div className="between" style={{ flexWrap: "wrap", gap: 6 }}>
        <div className="stack" style={{ gap: 4 }}>
          <span className="label">{title}</span>
          <span className="small"><b>{one.distancia || one.duracion || "hasta pulsar vuelta"}</b>{one.objetivo && <span className="muted"> · {one.objetivo}</span>}</span>
        </div>
        {watch && <SendToWatch id={watch.id} sentAt={watch.sentAt} failed={watch.failed} />}
      </div>
    </div>
  );
  return (
    <div className="inset" style={{ gap: 10 }}>
      <div className="between" style={{ flexWrap: "wrap", gap: 6 }}>
        <span className="label">{title ?? "Paso a paso"}</span>
        {watch && <SendToWatch id={watch.id} sentAt={watch.sentAt} failed={watch.failed} />}
      </div>
      <div aria-hidden="true" style={{ display: "flex", gap: 3 }}>
        {flat(steps).map((s, i) => (
          <span key={i} style={{ flex: weight(s), height: 10, borderRadius: 5, background: COLOR[(s.tipo || "").toLowerCase()] ?? "var(--accent)", minWidth: 4 }} />
        ))}
      </div>
      {steps.map((s, i) =>
        (s.tipo || "").toLowerCase() === "repetir" && Array.isArray(s.pasos) ? (
          <div key={i} className="stack" style={{ gap: 6, border: "1px dashed var(--border-strong)", borderRadius: 12, padding: "8px 10px" }}>
            <span className="small" style={{ fontWeight: 700 }}>Repetir {s.veces ?? "?"} veces</span>
            {s.pasos.map((p, j) => <Row key={j} s={p} />)}
          </div>
        ) : (
          <Row key={i} s={s} />
        ),
      )}
    </div>
  );
}
