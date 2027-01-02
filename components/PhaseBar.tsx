const PHASES = [
  { key: "base", label: "Base", w: 7 },
  { key: "desarrollo", label: "Desarrollo", w: 8 },
  { key: "especifico", label: "Específico", w: 6 },
  { key: "afinamiento", label: "", w: 2 },
] as const;

export const phaseName = (phase: string) => ({ base: "Fase base", desarrollo: "Fase de desarrollo", especifico: "Fase específica" } as Record<string, string>)[phase] ?? "Puesta a punto";

/** Barra de fases hasta la carrera A. */
export default function PhaseBar({ current }: { current: string }) {
  const idx = PHASES.findIndex((p) => p.key === current);
  const cols = PHASES.map((p) => `${p.w}fr`).join(" ");
  return (
    <div className="stack" style={{ gap: 6 }} aria-label={`Fase: ${PHASES[idx]?.label || "puesta a punto"}`}>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4 }}>
        {PHASES.map((p, i) => (
          <span key={p.key} style={{ height: 6, borderRadius: 3, background: i <= idx ? "var(--accent)" : "var(--track)", opacity: i < idx ? 0.45 : 1 }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4 }}>
        {PHASES.map((p, i) => (
          <span key={p.key} className="xs" style={{ fontWeight: i === idx ? 800 : 500, color: i === idx ? "var(--accent-ink)" : "var(--muted)" }}>
            {i === 3 && idx === 3 ? "Puesta a punto" : p.label}
          </span>
        ))}
      </div>
    </div>
  );
}
