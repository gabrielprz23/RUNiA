"use client";
import { useState } from "react";
import { SplitsCard } from "./ActivityCards";
import { clock, pace } from "@/lib/format";
import type { Activity } from "@/lib/types";
import type { StepRow, StepsView } from "@/lib/laps";

const KIND_COLOR: Record<StepRow["kind"], string> = { warmup: "var(--z1)", active: "var(--accent)", rest: "var(--border-strong)", cooldown: "var(--z1)", other: "var(--z2)" };
const COLS = "minmax(0,1fr) 46px 44px 40px 28px";
const dist = (m: number) => (m >= 1000 ? (m / 1000).toFixed(2).replace(".", ",") : `${Math.round(m)} m`);

/** Parciales con dos vistas: por km y por pasos del entreno (cada paso completo, desplegable por km). */
export default function SplitsPanel({ splits, steps, manual }: { splits: Activity["splits"]; steps: StepsView | null; manual?: boolean }) {
  const hasKm = !!splits?.length;
  const hasSteps = !!steps?.rows.length;
  const [mode, setMode] = useState<"km" | "pasos">(hasSteps && !manual ? "pasos" : "km");
  if (!hasKm && !hasSteps) return null;
  if (!hasSteps) return <SplitsCard splits={splits!} />;
  const view = hasKm ? mode : "pasos";

  return (
    <div className="stack" style={{ gap: 0, position: "relative" }}>
      {hasKm && (
        <div role="tablist" aria-label="Ver parciales" style={{ position: "absolute", top: 14, right: 14, zIndex: 1, display: "flex", background: "var(--sunken)", borderRadius: 10, padding: 3, gap: 2 }}>
          {(["km", "pasos"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={view === m} onClick={() => setMode(m)}
              style={{ border: 0, borderRadius: 8, padding: "6px 10px", fontSize: 13, fontWeight: 600, cursor: "pointer", background: view === m ? "var(--surface)" : "transparent", color: view === m ? "var(--ink)" : "var(--muted)" }}>
              {m === "km" ? "Por km" : manual ? "Por vueltas" : "Por pasos"}
            </button>
          ))}
        </div>
      )}
      {view === "km" ? <SplitsCard splits={splits!} /> : <StepsCard view={steps!} title={manual ? "Vueltas" : "Pasos"} />}
    </div>
  );
}

function StepsCard({ view, title }: { view: StepsView; title: string }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggle = (i: number) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });

  return (
    <section className="card" style={{ gap: 4 }}>
      <h2 className="h3 display" style={{ marginBottom: 6 }}>{title}</h2>
      <div className="muted" style={{ display: "grid", gridTemplateColumns: COLS, padding: "4px 0", gap: 5, fontSize: 11 }}>
        <span style={{ paddingLeft: 22 }}>Paso</span><span style={{ textAlign: "right" }}>Tiempo</span><span style={{ textAlign: "right" }}>Dist.</span><span style={{ textAlign: "right" }}>Ritmo</span><span style={{ textAlign: "right" }}>FC</span>
      </div>
      {view.rows.map((r, i) => {
        const strong = r.kind === "active";
        const rest = r.kind === "rest";
        const can = r.parts.length > 1;
        const isOpen = open.has(i);
        const cells = (
          <>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span aria-hidden="true" style={{ width: 10, flex: "none", color: "var(--muted)", fontSize: 9, transition: "transform .15s", transform: isOpen ? "rotate(90deg)" : "none", visibility: can ? "visible" : "hidden" }}>▶</span>
              <i aria-hidden="true" style={{ width: 3, alignSelf: "stretch", minHeight: 18, borderRadius: 2, background: KIND_COLOR[r.kind], flex: "none" }} />
              <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                <span style={{ fontWeight: strong ? 650 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</span>
                {r.target && !rest && <span className="muted" style={{ fontWeight: 400, fontSize: 11, lineHeight: 1.3, whiteSpace: "nowrap" }}>obj. {r.target}</span>}
              </span>
            </span>
            <span style={{ textAlign: "right" }}>{clock(r.duration_s)}</span>
            <span style={{ textAlign: "right" }}>{dist(r.distance_m)}</span>
            <span style={{ textAlign: "right", fontWeight: strong ? 650 : 400 }}>{pace(r.speed)}</span>
            <span style={{ textAlign: "right" }}>{r.avg_hr ?? "—"}</span>
          </>
        );
        const rowStyle: React.CSSProperties = { display: "grid", gridTemplateColumns: COLS, gap: 5, alignItems: "center", padding: "7px 0", whiteSpace: "nowrap", borderWidth: "1px 0 0 0", borderStyle: "solid", borderColor: "var(--border)", fontVariantNumeric: "tabular-nums", color: rest ? "var(--muted)" : "var(--ink)", width: "100%", background: "none", fontFamily: "inherit", fontSize: 13, lineHeight: 1.35, textAlign: "left" };
        return (
          <div key={i}>
            {can ? (
              <button type="button" aria-expanded={isOpen} onClick={() => toggle(i)} style={{ ...rowStyle, cursor: "pointer" }}>{cells}</button>
            ) : (
              <div style={rowStyle}>{cells}</div>
            )}
            {can && isOpen && (
              <div style={{ paddingBottom: 6 }}>
                {r.parts.map((p, j) => (
                  <div key={j} style={{ display: "grid", gridTemplateColumns: COLS, gap: 5, padding: "4px 0", color: "var(--muted)", fontVariantNumeric: "tabular-nums", fontSize: 12, whiteSpace: "nowrap" }}>
                    <span style={{ paddingLeft: 31 }}>{p.distance_m >= 950 && p.distance_m <= 1050 ? `Km ${j + 1}` : `Parte ${j + 1}`}</span>
                    <span style={{ textAlign: "right" }}>{clock(p.duration_s)}</span>
                    <span style={{ textAlign: "right" }}>{dist(p.distance_m)}</span>
                    <span style={{ textAlign: "right", color: "var(--ink)" }}>{pace(p.speed)}</span>
                    <span style={{ textAlign: "right" }}>{p.avg_hr ?? "—"}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {view.series && (
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 2, fontSize: 13 }}>
          <b>Series:</b> media {pace(view.series.speed)}/km{view.series.avg_hr ? ` · ${view.series.avg_hr} ppm` : ""}
        </div>
      )}
    </section>
  );
}
