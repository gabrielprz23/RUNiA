"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Botón que le pide algo concreto al entrenador. Antes explica qué va a pasar; es una consulta: el plan no se toca (lo asegura el servidor). */
export default function AskCoachButton({ label, message, note }: { label: string; message: string; note: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, consulta: true }) });
      if (!r.ok) { setErr((await r.json().catch(() => null))?.error || "No se ha podido enviar"); setBusy(false); return; }
      router.push("/entrenador");
    } catch { setErr("Sin conexión. Prueba otra vez."); setBusy(false); }
  };
  if (!open) return <button type="button" className="btn small secondary" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <div className="stack" role="group" aria-label={label} style={{ gap: 10, width: "100%", borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 12 }}>
      <b className="h4">{label}</b>
      <span className="small" style={{ lineHeight: 1.45 }}>{note}</span>
      {err && <span className="small error" role="alert">{err}</span>}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn small" onClick={go} disabled={busy}>{busy ? "Enviando…" : "Pedir al entrenador"}</button>
        <button type="button" className="btn small secondary" onClick={() => setOpen(false)} disabled={busy}>Cancelar</button>
      </div>
    </div>
  );
}
