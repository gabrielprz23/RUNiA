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

/** La sesión paso a paso, tal cual se mete en Garmin Connect. */
export default function WorkoutSteps({ steps, watch }: { steps?: Step[] | null; watch?: { id: string; sentAt: string | null; failed?: boolean } | null }) {
  if (!Array.isArray(steps) || !steps.length) return null;
  steps = normalizeSteps(steps);
  return (
    <div className="inset" style={{ gap: 10 }}>
      <div className="between" style={{ flexWrap: "wrap", gap: 6 }}>
        <span className="label">Paso a paso</span>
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
