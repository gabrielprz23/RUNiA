"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GARMIN_TYPES, SPORT_PALETTE, type Intensity, type SportDef } from "@/lib/sports";

const INTENSITY: Record<Intensity, string> = { dura: "Dura", media: "Media", suave: "Suave" };
const F = 16;

/** Lista de deportes y formulario para añadir uno propio. */
export default function SportsEditor({ sports }: { sports: SportDef[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [color, setColor] = useState(SPORT_PALETTE[5]);
  const [intensity, setIntensity] = useState<Intensity>("media");
  const [garmin, setGarmin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const call = async (method: "POST" | "DELETE", body: unknown) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/sports", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido guardar");
      setAdding(false);
      setLabel("");
      setGarmin("");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 0, marginTop: 8 }}>
      {sports.filter((s) => s.key !== "other").map((s) => (
        <div key={s.key} className="between small" style={{ padding: "8px 0", borderTop: "1px solid var(--border)", gap: 8 }}>
          <span className="row" style={{ gap: 8, minWidth: 0 }}>
            <i aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: s.color, flex: "none" }} />
            <span style={{ fontWeight: 500 }}>{s.label}</span>
          </span>
          <span className="row xs muted" style={{ gap: 10, flex: "none" }}>
            {s.key === "running" ? "Se planifica" : `Carga ${INTENSITY[s.intensity].toLowerCase()}`}
            {s.custom && <button type="button" className="link-btn" style={{ fontSize: 12, color: "var(--danger)" }} disabled={busy} onClick={() => call("DELETE", { label: s.label })} aria-label={`Quitar ${s.label}`}>Quitar</button>}
          </span>
        </div>
      ))}

      {!adding ? (
        <button type="button" className="link-btn" style={{ alignSelf: "flex-start", marginTop: 10 }} onClick={() => setAdding(true)}>+ Añadir deporte</button>
      ) : (
        <div className="stack" style={{ gap: 10, marginTop: 10, padding: 12, borderRadius: 14, background: "var(--sunken)" }}>
          <b className="small">Nuevo deporte</b>
          <input className="input" aria-label="Nombre del deporte" style={{ fontSize: F }} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nombre (p. ej. Baloncesto)" maxLength={30} />
          <div className="stack" style={{ gap: 6 }}>
            <span className="xs muted">Color</span>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {SPORT_PALETTE.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={color === c}
                  style={{ width: 28, height: 28, borderRadius: "50%", background: c, border: color === c ? "3px solid var(--ink)" : "3px solid transparent", cursor: "pointer" }} />
              ))}
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <label className="stack xs muted" style={{ gap: 4, flex: 1 }}>
              Carga para planificar
              <select className="select" style={{ fontSize: F }} value={intensity} onChange={(e) => setIntensity(e.target.value as Intensity)}>
                <option value="dura">Dura</option><option value="media">Media</option><option value="suave">Suave</option>
              </select>
            </label>
            <label className="stack xs muted" style={{ gap: 4, flex: 1.4 }}>
              Reconocer desde Garmin
              <select className="select" style={{ fontSize: F }} value={garmin} onChange={(e) => setGarmin(e.target.value)}>
                <option value="">No, lo elijo yo</option>
                {GARMIN_TYPES.map((g) => <option key={g.label} value={g.keys.join(",")}>{g.label}</option>)}
              </select>
            </label>
          </div>
          <div className="row" style={{ gap: 14 }}>
            <button type="button" className="btn small" disabled={busy || !label.trim()} onClick={() => call("POST", { label, color, intensity, garmin: garmin ? garmin.split(",") : [] })}>{busy ? "Guardando…" : "Añadir"}</button>
            <button type="button" className="link-btn" style={{ color: "var(--muted)" }} onClick={() => { setAdding(false); setErr(null); }}>Cancelar</button>
          </div>
          <span className="xs muted">Si no se reconoce solo, en la actividad usa «Cambiar tipo» y la app lo recordará para las siguientes.</span>
        </div>
      )}
      {err && <span className="error" style={{ marginTop: 6 }}>{err}</span>}
    </div>
  );
}
