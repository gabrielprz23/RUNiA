"use client";
import { useState } from "react";

const W = 340, H = 170;
const DAY = 864e5;
const t = (d: string) => Date.parse(`${d}T12:00:00Z`);
const day = (d: string) => `${Number(d.slice(8))} ${["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][Number(d.slice(5, 7)) - 1]}`;
function clock(s: number) {
  const r = Math.round(s), h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), x = String(r % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
}

/** La estimación semana a semana, con el hueco que queda hasta el día de la carrera y la línea del objetivo. */
export default function GoalChart({ points, target, race, unit = "" }: { points: { date: string; value: number }[]; target: number | null; race: string; unit?: string }) {
  const [idx, setIdx] = useState<number | null>(null);
  const shown = idx ?? points.length - 1, cur = points[shown], first = points[0];
  const vals = [...points.map((p) => p.value), ...(target ? [target] : [])];
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals), pad = Math.max((hi0 - lo0) * 0.16, hi0 * 0.004);
  const lo = lo0 - pad, hi = hi0 + pad;
  // Si la carrera queda muy lejos, el hueco hasta ella se acorta para que lo ya hecho ocupe al menos media gráfica
  const t0 = t(first.date), tn = t(points[points.length - 1].date), t1 = Math.min(Math.max(t(race), tn + DAY), tn + Math.max(tn - t0, 7 * DAY));
  const x = (d: string) => Math.min(1, (t(d) - t0) / (t1 - t0)) * W;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const pick = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect(), at = ((clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.date) - at) < Math.abs(x(points[best].date) - at)) best = i; });
    setIdx(best);
  };
  const dot = (d: string, v: number, size: number, style: React.CSSProperties) => (
    <span aria-hidden="true" style={{ position: "absolute", left: `calc(${(x(d) / W) * 100}% - ${size / 2}px)`, top: y(v) - size / 2, width: size, height: size, borderRadius: "50%", ...style }} />
  );
  const diff = Math.round(last.value) - Math.round(first.value);
  const cell = (k: string, v: string, end = false) => (
    <span className="stack" style={{ gap: 2, alignItems: end ? "flex-end" : "flex-start" }}><span className="xs muted">{k}</span><b className="num-md">{v}{unit && <span className="small muted"> {unit}</span>}</b></span>
  );
  // La etiqueta del objetivo, en el lado de la línea que queda libre
  const below = target != null && y(target) < H * 0.5;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="between" style={{ marginBottom: 4 }}>
        {idx == null ? (
          <>
            {cell("Al empezar", clock(first.value))}
            {cell(diff > 0 ? "Diferencia" : "Mejora", `${diff > 0 ? "+" : ""}${clock(Math.abs(diff))}`, true)}
          </>
        ) : cell(shown === points.length - 1 ? "Hoy" : day(cur.date), clock(cur.value))}
      </div>
      <div role="img" aria-label={`Estimación: ${clock(first.value)} el ${day(first.date)} y ${clock(last.value)} hoy${target ? `. Objetivo: ${clock(target)}` : ""}`}
        style={{ position: "relative", height: H, touchAction: "pan-y" }}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setIdx(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
          <line x1="0" x2={W} y1={H} y2={H} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {target != null && <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />}
          <path d={`${line} L${x(last.date).toFixed(1)},${H} L0,${H} Z`} fill="var(--accent)" opacity="0.08" />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {idx != null && <line x1={x(cur.date)} x2={x(cur.date)} y1="0" y2={H} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {target != null && dot(race, target, 12, { background: "var(--surface)", boxShadow: "inset 0 0 0 3px var(--ink)" })}
        {dot(cur.date, cur.value, 12, { background: "var(--accent)", boxShadow: "0 0 0 2px var(--surface)" })}
        {target != null && <span className="xs" style={{ position: "absolute", right: 0, top: y(target) + (below ? 9 : -25), fontWeight: 700, background: "var(--surface)", borderRadius: 6, padding: "0 4px" }}>Objetivo {clock(target)}</span>}
      </div>
      <div className="between xs muted">
        <span>{day(first.date)}</span><span>Carrera · {day(race)}</span>
      </div>
    </div>
  );
}

/** Kilómetros de carrera por semana. */
export function WeekKm({ weeks }: { weeks: { week: string; km: number }[] }) {
  const [sel, setSel] = useState(weeks.length - 1);
  const max = Math.max(...weeks.map((w) => w.km), 1), cur = weeks[sel];
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="between" style={{ alignItems: "baseline" }}>
        <span className="small muted">{sel === weeks.length - 1 ? "Esta semana" : `Semana del ${day(cur.week)}`}</span>
        <b className="num-md">{Math.round(cur.km)} <span className="small muted">km</span></b>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))`, gap: weeks.length > 16 ? 2 : 4, height: 96 }}>
        {weeks.map((w, i) => (
          <button key={w.week} type="button" onClick={() => setSel(i)} onPointerEnter={() => setSel(i)} aria-label={`Semana del ${day(w.week)}: ${Math.round(w.km)} km`}
            style={{ height: "100%", display: "flex", alignItems: "flex-end", background: "none", border: 0, padding: 0, cursor: "pointer" }}>
            <span style={{ width: "100%", height: `${(w.km / max) * 100}%`, minHeight: 3, borderRadius: "4px 4px 0 0", background: "var(--accent)", opacity: i === sel ? 1 : 0.35 }} />
          </button>
        ))}
      </div>
    </div>
  );
}
