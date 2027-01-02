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
      const res = await fetch("/api/coach/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ week, fondo: true }) });
      const data = await res.json().catch(() => ({ error: res.status === 504 ? "Ha tardado demasiado. Prueba otra vez." : `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido preparar la semana");
      // Sigue en el servidor: se pregunta hasta que termina (si sale de la app, al volver ya está)
      for (;;) {
        await new Promise((r) => setTimeout(r, 2500));
        const st = await fetch("/api/coach/plan", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
        if (st?.estado === "error") throw new Error(st.error || "No se ha podido preparar la semana");
        if (st && st.estado !== "haciendo") break;
      }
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
