"use client";
import { useState } from "react";

type Mode = "activar" | "invitacion" | "olvidada" | "clave";
const input = { fontSize: 16 }; // por debajo, el iPhone hace zoom al escribir

/** Crear la cuenta, activarla o cambiar la contraseña: el mismo formulario. */
export default function AccountForm({ mode, code, email = "", next = "/", button }: { mode: Mode; code?: string; email?: string; next?: string; button: string }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState(false);
  const withEmail = mode === "activar" || mode === "invitacion", withCurrent = mode === "activar" || mode === "clave";
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), form = e.currentTarget;
    setBusy(true); setErr(null); setOk(false);
    try {
      const r = await fetch(`/api/cuenta/${mode === "olvidada" ? "invitacion" : mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, email: f.get("email"), actual: f.get("actual"), password: f.get("password") }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      if (mode === "clave") { form.reset(); setOk(true); setBusy(false); } else window.location.href = next;
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <form onSubmit={send} className="card">
      {withCurrent && <div className="field"><label htmlFor="actual">Contraseña actual</label><input id="actual" name="actual" type="password" className="input" style={input} autoComplete="current-password" required /></div>}
      {withEmail
        ? <div className="field"><label htmlFor="email">Correo</label><input id="email" name="email" type="email" className="input" style={input} autoComplete="username" autoCapitalize="none" defaultValue={email} required /></div>
        : <input type="hidden" name="username" autoComplete="username" defaultValue={email} />}
      <div className="field"><label htmlFor="password">{mode === "invitacion" ? "Contraseña" : "Contraseña nueva"}</label><input id="password" name="password" type="password" className="input" style={input} autoComplete="new-password" minLength={8} required /><span className="xs muted">Mínimo 8 caracteres</span></div>
      {err && <span className="error" role="alert">{err}</span>}
      {ok && <span className="small" role="status" style={{ color: "var(--ok)", fontWeight: 600 }}>Contraseña cambiada</span>}
      <button className="btn" disabled={busy}>{busy ? "Un momento…" : button}</button>
    </form>
  );
}
