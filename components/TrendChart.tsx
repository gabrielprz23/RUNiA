"use client";
import { useState } from "react";

const W = 340, H = 90;

/** Línea de 30 días con la franja de "lo normal en ti" y lectura al tocar. */
export default function TrendChart({ title, unit, color, points, band, fmt = "int" }: {
  title: string; unit: string; color: string;
  points: { date: string; value: number | null }[];
  band?: [number, number] | null; fmt?: "int" | "1dec";
}) {
  const [idx, setIdx] = useState<number | null>(null);
  const vals = points.map((p) => p.value).filter((v): v is number => v != null);
  if (vals.length < 3) {
    return (
      <div className="stack" style={{ gap: 4 }}>
        <span className="small" style={{ fontWeight: 600 }}>{title}</span>
        <span className="xs muted">Aún no hay datos suficientes.</span>
      </div>
    );
  }
  const f = (v: number) => (fmt === "1dec" ? v.toFixed(1).replace(".", ",") : String(Math.round(v)));
  let lo = Math.min(...vals, band?.[0] ?? Infinity), hi = Math.max(...vals, band?.[1] ?? -Infinity);
  const pad = Math.max((hi - lo) * 0.15, 1); lo -= pad; hi += pad;
  const n = points.length;
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => H - 6 - ((v - lo) / (hi - lo)) * (H - 12);
  let d = "", started = false;
  points.forEach((p, i) => {
    if (p.value == null) { started = false; return; }
    d += `${started ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `;
    started = true;
  });
  const lastIdx = [...points.keys()].reverse().find((i) => points[i].value != null)!;
  const shown = idx != null && points[idx].value != null ? idx : lastIdx;
  const v = points[shown].value!;
  const out = band ? (v < band[0] ? "bajo" : v > band[1] ? "alto" : null) : null;
  const pick = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setIdx(Math.max(0, Math.min(n - 1, Math.round(((clientX - r.left) / r.width) * (n - 1)))));
  };
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="between">
        <span className="small" style={{ fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <i aria-hidden="true" style={{ width: 10, height: 3, borderRadius: 2, background: color, display: "inline-block" }} />{title}
        </span>
        <span className="small" style={{ fontVariantNumeric: "tabular-nums" }}>
          <b>{f(v)}</b> <span className="muted">{unit} · {points[shown].date.slice(8)}/{points[shown].date.slice(5, 7)}{out ? ` · ${out}` : ""}</span>
        </span>
      </div>
      <div style={{ position: "relative", height: H, touchAction: "pan-y" }}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setIdx(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} aria-hidden="true" style={{ display: "block" }}>
          {band && <rect x="0" width={W} y={y(band[1])} height={Math.max(1, y(band[0]) - y(band[1]))} fill={color} opacity="0.1" />}
          <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span style={{ position: "absolute", left: `calc(${(x(shown) / W) * 100}% - 5px)`, top: y(v) - 5, width: 10, height: 10, borderRadius: "50%", background: color, boxShadow: "0 0 0 2px var(--surface)" }} />
      </div>
      {band && <span className="xs muted">Normal en ti: {f(band[0])}–{f(band[1])} {unit}</span>}
    </div>
  );
}
