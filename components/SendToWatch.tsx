"use client";
import { useState } from "react";

type State = "idle" | "busy" | "ok" | "error";

/** Icono de reloj: gris = sin enviar, verde = en tu calendario de Garmin, rojo = error. Al tocarlo, envía (o reenvía). */
export default function SendToWatch({ id, sentAt, failed }: { id: string; sentAt: string | null; failed?: boolean }) {
  const [state, setState] = useState<State>(sentAt ? "ok" : failed ? "error" : "idle");
  const [err, setErr] = useState<string | null>(failed ? "Llegó a Garmin sin pasos. Toca para reintentar" : null);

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

  const color = state === "ok" ? "var(--ok)" : state === "error" ? "var(--danger)" : "var(--muted)";
  const label = state === "ok" ? "En tu reloj. Tocar para reenviar" : state === "error" ? "Error al enviar. Tocar para reintentar" : state === "busy" ? "Enviando al reloj" : "Enviar al reloj";

  return (
    <>
      <button type="button" onClick={send} disabled={state === "busy"} aria-label={label} title={label}
        style={{ width: 38, height: 38, borderRadius: "50%", flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
          border: `1.5px solid ${color}`, background: state === "ok" ? "var(--ok-soft)" : state === "error" ? "color-mix(in srgb, var(--danger) 12%, transparent)" : "var(--surface)", color }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={state === "busy" ? "pulse" : undefined}>
          <path d="M8.5 6V3h7v3M8.5 18v3h7v-3" />
          <rect x="5.5" y="6" width="13" height="12" rx="3.5" />
          {state === "ok" ? <path d="M9 12.2l2.2 2.2L15.2 10" /> : state === "error" ? <path d="M12 9v3.5M12 15.2v.1" /> : <path d="M9 12h6M12.8 9.6L15.2 12l-2.4 2.4" />}
        </svg>
      </button>
      {err && <span className="error xs" style={{ flexBasis: "100%", textAlign: "right" }}>{err}</span>}
    </>
  );
}
