"use client";
import { useState } from "react";

import { BASE_SPORTS, sportColor, sportLabel } from "@/lib/sports";

const ORDER = BASE_SPORTS.map((s) => s.key);

export default function LoadChart({ loads }: { loads: { week: string; total: number; bySport: Record<string, number> }[] }) {
  const [sel, setSel] = useState(loads.length - 1);
  const max = Math.max(...loads.map((l) => l.total), 1);
  const s = loads[sel];
  // Los deportes que aparecen en estas semanas, en orden fijo
  const SPORTS = [...new Set(loads.flatMap((l) => Object.keys(l.bySport)))]
    .sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99))
    .map((key) => ({ key, label: sportLabel(key), color: sportColor(key) }));
  return (
    <div className="stack-md" style={{ gap: 12 }}>
      <div className="between small">
        <span className="muted">Semana del {s.week.slice(8)}/{s.week.slice(5, 7)}{sel === loads.length - 1 ? " (en curso)" : ""}</span>
        <b style={{ fontVariantNumeric: "tabular-nums" }}>{s.total}</b>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${loads.length}, minmax(0, 1fr))`, gap: 6, alignItems: "end", height: 120 }}>
        {loads.map((l, i) => (
          <button key={l.week} onClick={() => setSel(i)} aria-label={`Semana del ${l.week}: carga ${l.total}`}
            style={{ height: "100%", display: "flex", flexDirection: "column-reverse", gap: 2, background: "none", border: 0, padding: "0 0 6px", cursor: "pointer", borderBottom: i === sel ? "3px solid var(--ink)" : "3px solid transparent" }}>
            {SPORTS.map((sp) => {
              const v = l.bySport[sp.key] || 0;
              return v > 0 ? <span key={sp.key} style={{ height: `${(v / max) * 100}%`, background: sp.color, borderRadius: 4, minHeight: 3 }} /> : null;
            })}
          </button>
        ))}
      </div>
      <div className="legend">
        {SPORTS.map((sp) => (
          <span key={sp.key}><i style={{ background: sp.color }} />{sp.label}{s.bySport[sp.key] ? ` ${s.bySport[sp.key]}` : ""}</span>
        ))}
      </div>
    </div>
  );
}
