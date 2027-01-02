"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Botón que le manda una petición concreta al entrenador y abre el chat. */
export default function AskCoachButton({ label, message, secondary = true }: { label: string; message: string; secondary?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
      if (!r.ok) { setErr((await r.json().catch(() => null))?.error || "No se ha podido enviar"); return; }
      router.push("/entrenador");
    } catch { setErr("Sin conexión. Prueba otra vez."); } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button className={`btn small ${secondary ? "secondary" : ""}`} onClick={go} disabled={busy}>{busy ? "Enviando…" : label}</button>
      {err && <span className="small error" role="alert">{err}</span>}
    </>
  );
}
