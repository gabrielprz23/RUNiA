"use client";
import { useState } from "react";

type State = "idle" | "busy" | "ok" | "error";

/** Icono de reloj: gris = sin enviar, verde = en tu calendario de Garmin, rojo = error. Al tocarlo, envía (o reenvía). */
export default function SendToWatch({ id, sentAt, failed }: { id: string; sentAt: string | null; failed?: boolean }) {
  const [state, setState] = useState<State>(sentAt ? "ok" : failed ? "error" : "idle");
  const [err, setErr] = useState<string | null>(failed ? "No ha llegado bien al reloj. Toca para reintentar" : null);

  const send = async () => {
    setState("busy");
    setErr(null);
    try {
      const res = await fetch("/api/intervals/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido enviar");
      setState("ok");
    } catch (e) {
      setErr((e as Error).message);
      setState("error");
    }
  };

  const color = state === "ok" ? undefined : state === "error" ? "var(--danger)" : "var(--muted)";
  const label = state === "ok" ? "En tu reloj. Tocar para reenviar" : state === "error" ? "Error al enviar. Tocar para reintentar" : state === "busy" ? "Enviando al reloj" : "Enviar al reloj";

  return (
    <>
      <button type="button" onClick={send} disabled={state === "busy"} aria-label={label} title={label} className={state === "ok" ? "watch-ok" : undefined}
        style={{ width: 36, height: 36, flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", border: "none", background: "transparent", padding: 0, color }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={state === "busy" ? "pulse" : undefined}>
          <path d="M9 6.5l.6-3h4.8l.6 3M9 17.5l.6 3h4.8l.6-3" />
          <rect x="6" y="6.5" width="12" height="11" rx="3.5" />
          {state === "ok" ? <path d="M9.6 12.1l1.7 1.7 3.1-3.3" /> : state === "error" ? <path d="M12 9.6v2.6M12 14.4v.1" /> : <path d="M12 9.4v3.1l1.9 1.2" />}
        </svg>
      </button>
      {err && <span className="error xs" style={{ flexBasis: "100%", textAlign: "right" }}>{err}</span>}
    </>
  );
}
