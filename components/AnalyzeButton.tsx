"use client";
import { useState } from "react";

export default function AnalyzeButton({ id, label = "Analizar", subtle = false }: { id: number; label?: string; subtle?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/coach/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await res.json().catch(() => ({ error: res.status === 504 ? "Ha tardado demasiado. Prueba otra vez." : `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "Error");
      // Recarga completa: más fiable que refrescar solo una parte de la pantalla
      window.location.reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <button className={subtle ? "link-btn xs" : "btn secondary"} style={subtle ? { color: "var(--muted)", fontWeight: 500, alignSelf: "center" } : undefined} onClick={run} disabled={busy}>{busy ? "Analizando…" : label}</button>
      {busy && <span className="xs muted" style={{ textAlign: "center" }}>Un análisis completo puede tardar 1-2 minutos. No cierres la app.</span>}
      {err && <span className="error">{err}</span>}
    </div>
  );
}
