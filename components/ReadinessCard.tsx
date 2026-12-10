import Link from "next/link";
import type { Readiness } from "@/lib/readiness";
import type { Checkin } from "@/lib/readiness";
import CheckinCard from "./CheckinCard";

const TITLE = { verde: "Listo para entrenar", ambar: "Precaución", rojo: "Toca recuperar", sin_datos: "Estado de hoy" } as const;

export default function ReadinessCard({ r, checkin }: { r: Readiness; checkin: Checkin | null }) {
  const m = r.metrics;
  const tiles: [string, string][] = [];
  if (m.sleepH != null) tiles.push(["Sueño", `${m.sleepH.toString().replace(".", ",")} h`]);
  if (m.hrv != null) tiles.push(["VFC", `${m.hrv} ms`]);
  if (m.rhr != null) tiles.push(["FC reposo", `${m.rhr}`]);
  if (m.bb != null) tiles.push(["Body Battery", `${m.bb}`]);
  return (
    <section className="card">
      <div className="between">
        <span className="row" style={{ gap: 8 }}>
          <span className={`light ${r.level}`} aria-hidden="true" />
          <span style={{ fontWeight: 700 }}>{TITLE[r.level]}</span>
          {r.level !== "sin_datos" && <span className="xs muted">({{ verde: "verde", ambar: "ámbar", rojo: "rojo" }[r.level]})</span>}
        </span>
        <Link href="/recuperacion" className="small" style={{ fontWeight: 600 }}>Recuperación</Link>
      </div>
      {tiles.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`, gap: 8 }}>
          {tiles.map(([l, v]) => (
            <div key={l} className="stack" style={{ gap: 2 }}>
              <span style={{ fontSize: 17, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{v}</span>
              <span className="stat-label">{l}</span>
            </div>
          ))}
        </div>
      )}
      <p className="body" style={{ color: "var(--ink)" }}>{r.summary}</p>
      <div className="inset" style={{ padding: "10px 12px" }}>
        <span className="label">Qué hacer hoy</span>
        <p className="body">{r.advice}</p>
      </div>
      {checkin ? (
        <span className="xs muted">Hoy dices: piernas {checkin.piernas}/5 · ánimo {checkin.animo}/5</span>
      ) : (
        <CheckinCard />
      )}
    </section>
  );
}
