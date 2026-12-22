import { doseText, strengthById, type StrengthBlock } from "@/lib/strength";

/** Sesión de fuerza o movilidad: bloques con sus ejercicios. Al tocar uno se ve cómo se hace. */
export default function StrengthSession({ blocks }: { blocks: StrengthBlock[] }) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      {blocks.map((b, i) => (
        <div key={i} className="inset" style={{ gap: 2 }}>
          <div className="between" style={{ alignItems: "baseline" }}>
            <span className="label">{b.titulo}</span>
            {b.vueltas && <span className="xs muted" style={{ fontWeight: 700 }}>{b.vueltas} {b.vueltas === 1 ? "vuelta" : "vueltas"}</span>}
          </div>
          {b.ejercicios.map((e, j) => {
            const como = strengthById(e.id)?.como;
            const sub = [e.peso, e.descanso ? `descanso ${e.descanso}` : null].filter(Boolean).join(" · ");
            const row = (
              <span className="between" style={{ alignItems: "baseline", gap: 12 }}>
                <span style={{ minWidth: 0, fontSize: 15, fontWeight: 600 }}>{e.nombre}</span>
                <span className="small" style={{ textAlign: "right", flex: "none", maxWidth: "50%", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{doseText(e, b.vueltas)}</span>
              </span>
            );
            return (
              <div key={j} style={{ borderTop: j ? "1px solid var(--border)" : undefined, padding: "10px 0" }}>
                {como ? (
                  <details className="ex">
                    <summary>{row}{sub && <span className="xs muted" style={{ display: "block", marginTop: 2 }}>{sub}</span>}</summary>
                    <p className="small" style={{ margin: "6px 0 0", color: "var(--body)" }}>{como}</p>
                  </details>
                ) : <>{row}{sub && <span className="xs muted">{sub}</span>}</>}
              </div>
            );
          })}
        </div>
      ))}
      <span className="xs muted">Toca un ejercicio para ver cómo se hace.</span>
    </div>
  );
}
