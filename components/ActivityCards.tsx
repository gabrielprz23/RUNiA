import { pace } from "@/lib/format";
import type { Activity } from "@/lib/types";

export function ZonesCard({ zones }: { zones: { floors: number[]; seconds: number[] } }) {
  const total = zones.seconds.reduce((x, y) => x + y, 0) || 1;
  const names = ["Recuperación", "Suave", "Aeróbico", "Umbral", "Máximo"];
  return (
    <section className="card">
      <h2 className="h3 display">Zonas de frecuencia cardiaca</h2>
      <div style={{ display: "flex", height: 14, gap: 2, borderRadius: 4, overflow: "hidden" }}>
        {zones.seconds.map((sec, i) => sec > 0 && (
          <div key={i} style={{ width: `${(sec / total) * 100}%`, background: `var(--z${i + 1})`, minWidth: 2 }} title={`Z${i + 1}`} />
        ))}
      </div>
      <div className="stack" style={{ gap: 0 }}>
        {[...zones.seconds.keys()].reverse().map((i) => {
          const sec = zones.seconds[i];
          const hi = i < 4 ? zones.floors[i + 1] - 1 : null;
          return (
            <div key={i} className="between small" style={{ padding: "7px 0", borderTop: "1px solid var(--border)" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <i aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: `var(--z${i + 1})`, display: "inline-block" }} />
                <b>Z{i + 1}</b> <span className="muted">{names[i]} · {hi ? `${zones.floors[i]}-${hi}` : `>${zones.floors[i]}`} ppm</span>
              </span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>
                {Math.round(sec / 60)} min <span className="muted">· {Math.round((sec / total) * 100)}%</span>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function SplitsCard({ splits }: { splits: NonNullable<Activity["splits"]> }) {
  const speeds = splits.map((s) => s.distance_m / s.duration_s);
  const fastest = Math.max(...speeds);
  const slowest = Math.min(...speeds);
  const tramos = splits[0]?.kind === "tramo";
  return (
    <section className="card" style={{ gap: 4 }}>
      <h2 className="h3 display" style={{ marginBottom: 6 }}>{tramos ? "Tramos de carrera" : "Parciales"}</h2>
      <div className="xs muted" style={{ display: "grid", gridTemplateColumns: "44px 1fr 64px 44px", padding: "4px 0" }}>
        <span>{tramos ? "Dist." : "Km"}</span><span /><span>Ritmo</span><span style={{ textAlign: "right" }}>FC</span>
      </div>
      {splits.map((s, i) => {
        const sp = speeds[i];
        const w = fastest === slowest ? 80 : 45 + ((sp - slowest) / (fastest - slowest)) * 55;
        const partial = tramos || s.distance_m < 950;
        return (
          <div key={s.n} className="small" style={{ display: "grid", gridTemplateColumns: "44px 1fr 64px 44px", alignItems: "center", padding: "7px 0", borderTop: "1px solid var(--border)", fontVariantNumeric: "tabular-nums" }}>
            <span>{partial ? `${(s.distance_m / 1000).toFixed(tramos ? 2 : 1).replace(".", ",")}` : s.n}</span>
            <div style={{ paddingRight: 12 }}><div style={{ height: 6, width: `${w}%`, background: sp === fastest ? "var(--accent)" : "var(--z2)", borderRadius: 4 }} /></div>
            <span>{pace(sp)}</span>
            <span style={{ textAlign: "right" }}>{s.avg_hr ?? "—"}</span>
          </div>
        );
      })}
    </section>
  );
}
