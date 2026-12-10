"use client";
import { useMemo, useRef, useState } from "react";

interface Series {
  t: number[];
  tm?: number[];
  brk?: boolean[];
  d: (number | null)[];
  hr: (number | null)[];
  pace: (number | null)[];
  alt: (number | null)[];
  cad: (number | null)[];
}

const W = 340;
const H = 110;

function fmtPace(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return sec === 60 ? `${m + 1}:00` : `${m}:${String(sec).padStart(2, "0")}`;
}
function fmtTime(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.round(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** Escala "redonda" (como Garmin): límites en múltiplos de un paso cómodo. */
function niceRange(min: number, max: number, steps: number[]): { lo: number; hi: number; ticks: number[] } {
  const span = Math.max(max - min, 1e-6);
  const step = steps.find((s) => span / s <= 4) ?? steps[steps.length - 1];
  const lo = Math.floor(min / step) * step;
  let hi = Math.ceil(max / step) * step;
  if (hi === lo) hi = lo + step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  return { lo, hi, ticks };
}

interface ChartDef {
  key: "pace" | "hr" | "alt" | "cad";
  title: string;
  color: string;
  invert?: boolean;
  fmt: (v: number) => string;
  unit: string;
  steps: number[];
  clamp?: [number, number];
}

const DEFS: ChartDef[] = [
  { key: "pace", title: "Ritmo", color: "var(--accent-ink)", invert: true, fmt: fmtPace, unit: "/km", steps: [30, 60, 120, 180, 300], clamp: [150, 600] },
  { key: "hr", title: "Frecuencia cardiaca", color: "var(--hybrid)", fmt: (v) => String(Math.round(v)), unit: "ppm", steps: [10, 20, 25, 50] },
  { key: "alt", title: "Altitud", color: "var(--muted)", fmt: (v) => String(Math.round(v)), unit: "m", steps: [1, 2, 5, 10, 20, 50, 100] },
  { key: "cad", title: "Cadencia", color: "var(--padel)", fmt: (v) => String(Math.round(v)), unit: "ppm", steps: [5, 10, 20, 40] },
];

export default function ActivityCharts({ series, canDistance, avg }: {
  series: Series;
  canDistance: boolean;
  avg?: { pace?: number | null; hr?: number | null; cad?: number | null };
}) {
  const [mode, setMode] = useState<"tiempo" | "distancia">("tiempo");
  const [idx, setIdx] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const brk = series.brk ?? series.t.map(() => false);

  const xs = useMemo(() => {
    if (mode === "distancia") {
      let last = 0;
      return series.d.map((d) => (d == null ? last : (last = d)));
    }
    return series.tm ?? series.t;
  }, [series, mode]);
  const xMax = Math.max(xs[xs.length - 1] || 0, 1e-6);
  const x = (i: number) => (Number(xs[i]) / xMax) * W;
  const pauses = brk.map((b, i) => (b ? i : -1)).filter((i) => i > 0);

  const charts = DEFS.map((def) => {
    const raw = series[def.key] as (number | null)[];
    const vals = raw.map((v) => (v == null || !Number.isFinite(v) ? null : def.clamp ? Math.min(def.clamp[1], Math.max(def.clamp[0], v)) : v));
    const nums = vals.filter((v): v is number => v != null);
    if (nums.length < 10) return null;
    const sorted = [...nums].sort((a, b) => a - b);
    // Para el ritmo se ignoran los extremos sueltos (arranques y frenadas)
    const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))];
    const { lo, hi, ticks } = niceRange(def.key === "pace" ? q(0.02) : sorted[0], def.key === "pace" ? q(0.99) : sorted[sorted.length - 1], def.steps);
    const y = (v: number) => {
      const r = (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo);
      return def.invert ? 2 + r * (H - 4) : H - 2 - r * (H - 4);
    };
    let line = "", area = "";
    let start: number | null = null, prev: number | null = null;
    const closeArea = () => { if (start != null && prev != null) area += `L${x(prev).toFixed(1)},${H} L${x(start).toFixed(1)},${H} Z `; };
    vals.forEach((v, i) => {
      if (v == null || brk[i]) { closeArea(); start = null; prev = null; if (v == null) return; }
      const cmd = start == null ? "M" : "L";
      if (start == null) start = i;
      line += `${cmd}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      area += `${cmd}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      prev = i;
    });
    closeArea();
    const avgVal = def.key === "pace" ? avg?.pace ?? null : def.key === "hr" ? avg?.hr ?? null : def.key === "cad" ? avg?.cad ?? null : null;
    return { def, vals, line, area, y, ticks, avgVal, min: sorted[0], max: sorted[sorted.length - 1] };
  }).filter(Boolean) as {
    def: ChartDef; vals: (number | null)[]; line: string; area: string; y: (v: number) => number;
    ticks: number[]; avgVal: number | null; min: number; max: number;
  }[];

  if (!charts.length) return null;

  const onMove = (clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;
    const target = ((clientX - box.left) / box.width) * xMax;
    let best = 0, bestD = Infinity;
    xs.forEach((xv, i) => { const dd = Math.abs(Number(xv) - target); if (dd < bestD) { bestD = dd; best = i; } });
    setIdx(best);
  };
  const fmtX = (v: number) => (mode === "distancia" ? `${v.toFixed(v >= 10 ? 1 : 2).replace(".", ",")} km` : fmtTime(v));
  const cursorPct = idx != null ? (Number(xs[idx]) / xMax) * 100 : null;

  return (
    <section className="card" style={{ gap: 16 }}>
      <div className="between">
        <h2 className="h3 display">Gráficas</h2>
        {idx != null ? (
          <span className="small" style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{fmtX(Number(xs[idx]))}</span>
        ) : canDistance ? (
          <div role="tablist" aria-label="Eje horizontal" style={{ display: "flex", background: "var(--sunken)", borderRadius: 10, padding: 3, gap: 2 }}>
            {(["tiempo", "distancia"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                style={{ border: 0, borderRadius: 8, padding: "6px 10px", fontSize: 13, fontWeight: 600, cursor: "pointer", background: mode === m ? "var(--surface)" : "transparent", color: mode === m ? "var(--ink)" : "var(--muted)" }}>
                {m === "tiempo" ? "Tiempo" : "Distancia"}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div ref={boxRef} className="stack-md" style={{ gap: 18, touchAction: "pan-y", userSelect: "none" }}
        onPointerMove={(e) => onMove(e.clientX)} onPointerDown={(e) => onMove(e.clientX)} onPointerLeave={() => setIdx(null)}>
        {charts.map(({ def, vals, line, area, y, ticks, avgVal, min, max }) => {
          const cur = idx != null ? vals[idx] : null;
          return (
            <div key={def.key} className="stack" style={{ gap: 6 }}>
              <div className="between">
                <span className="small" style={{ fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <i aria-hidden="true" style={{ width: 10, height: 3, borderRadius: 2, background: def.color, display: "inline-block" }} />
                  {def.title}
                </span>
                <span className="small" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {cur != null ? <b>{def.fmt(cur)} <span className="muted" style={{ fontWeight: 400 }}>{def.unit}</span></b>
                    : avgVal != null ? <span className="muted">media <b style={{ color: "var(--ink)" }}>{def.fmt(avgVal)}</b> {def.unit}</span>
                    : <span className="muted">{def.fmt(min)}–{def.fmt(max)} {def.unit}</span>}
                </span>
              </div>
              <div style={{ position: "relative", height: H }}>
                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} aria-hidden="true" style={{ display: "block" }}>
                  {ticks.map((tv) => <line key={tv} x1="0" x2={W} y1={y(tv)} y2={y(tv)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
                  {pauses.map((i) => <line key={`p${i}`} x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="var(--muted)" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" vectorEffect="non-scaling-stroke" />)}
                  <path d={area} fill={def.color} opacity="0.16" />
                  <path d={line} fill="none" stroke={def.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
                {ticks.map((tv, k) => (k === 0 || k === ticks.length - 1 || ticks.length <= 4) && (
                  <span key={tv} className="xs muted" style={{ position: "absolute", left: 0, top: Math.min(H - 14, Math.max(0, y(tv) - 15)), fontVariantNumeric: "tabular-nums", background: "var(--surface)", paddingRight: 4, lineHeight: "14px" }}>{def.fmt(tv)}</span>
                ))}
                {cursorPct != null && (
                  <>
                    <span style={{ position: "absolute", top: 0, bottom: 0, left: `${cursorPct}%`, width: 1, background: "var(--ink)", opacity: 0.4 }} />
                    {cur != null && <span style={{ position: "absolute", left: `calc(${cursorPct}% - 5px)`, top: y(cur) - 5, width: 10, height: 10, borderRadius: "50%", background: def.color, boxShadow: "0 0 0 2px var(--surface)" }} />}
                  </>
                )}
              </div>
            </div>
          );
        })}
        <div style={{ position: "relative", height: 16 }} className="xs muted">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <span key={f} style={{ position: "absolute", left: `${f * 100}%`, transform: f === 0 ? "none" : f === 1 ? "translateX(-100%)" : "translateX(-50%)", fontVariantNumeric: "tabular-nums" }}>{fmtX(xMax * f)}</span>
          ))}
        </div>
        {pauses.length > 0 && (
          <span className="xs muted" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <i aria-hidden="true" style={{ width: 0, height: 12, borderLeft: "1px dashed var(--muted)", display: "inline-block" }} /> Pausas
          </span>
        )}
      </div>
    </section>
  );
}
