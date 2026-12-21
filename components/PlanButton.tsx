"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PlanButton({ week, label = "Preparar la semana", subtle = false }: { week: string; label?: string; subtle?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    if (subtle && !window.confirm("Se volverán a planificar las sesiones pendientes de esta semana. Las ya realizadas no cambian.")) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/coach/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ week }) });
      const data = await res.json().catch(() => ({ error: res.status === 504 ? "Ha tardado demasiado. Prueba otra vez." : `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido preparar la semana");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (subtle) return (
    <div className="stack" style={{ alignItems: "center", gap: 4 }}>
      <button type="button" className="link-btn xs" style={{ color: "var(--muted)", fontWeight: 500 }} onClick={run} disabled={busy}>{busy ? "Regenerando el plan…" : label}</button>
      {err && <span className="error xs">{err}</span>}
    </div>
  );
  return (
    <div className="stack">
      <button className="btn" onClick={run} disabled={busy}>{busy ? "Tu entrenador está pensando…" : label}</button>
      {err && <span className="error">{err}</span>}
    </div>
  );
}
