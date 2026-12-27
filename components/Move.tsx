"use client";
import { useState } from "react";

const input = { fontSize: 16 };
const NAMES: Record<string, string> = { profile: "Tu perfil", activities: "Tus actividades", wellness_daily: "Tu recuperación", planned_workouts: "Tus planes", messages: "Tus conversaciones", kv: "Tus ajustes" };

export default function Move() {
  const [now, setNow] = useState<string | null>(null), [pct, setPct] = useState(0), [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ destino: string; totales: Record<string, number> } | null>(null);
  const call = async (body: unknown) => {
    const r = await fetch("/api/mudanza", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    return j;
  };
  const go = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErr(null); setPct(2); setNow("Creando tu cuenta");
    try {
      const { pase, tablas } = await call({ paso: "empezar", code: f.get("code"), email: f.get("email"), password: f.get("password") });
      for (const [i, tabla] of (tablas as string[]).entries()) {
        setNow(NAMES[tabla] ?? tabla);
        for (let desde: number | null = 0; desde != null;) { const r = await call({ paso: "tabla", pase, tabla, desde }); desde = r.sigue; }
        setPct(Math.round(((i + 1) / (tablas.length + 1)) * 100));
      }
      setNow("Comprobando que está todo");
      setDone(await call({ paso: "terminar", pase }));
    } catch (x) { setErr((x as Error).message); setNow(null); }
  };
  if (done) return (
    <section className="card">
      <h2 className="h3 display">Ya está todo</h2>
      <p className="body small" style={{ margin: 0 }}>{done.totales.activities} actividades, {done.totales.planned_workouts} entrenos planificados y {done.totales.messages} mensajes, comprobados uno a uno.</p>
      <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
        <li>Abre <b>{done.destino.replace("https://", "")}</b> en Safari o Chrome.</li>
        <li>Añádela a tu pantalla de inicio y entra con tu correo.</li>
        <li>Activa las notificaciones en Perfil.</li>
        <li>Quita este icono antiguo.</li>
      </ol>
      <a className="btn" href={done.destino} target="_blank" rel="noreferrer">Abrir la app nueva</a>
    </section>
  );
  return (
    <form onSubmit={go} className="card">
      <div className="field"><label htmlFor="code">Tu invitación</label><input id="code" name="code" className="input" style={input} autoCapitalize="none" autoComplete="off" placeholder="Pega aquí el enlace" required disabled={!!now} /></div>
      <div className="field"><label htmlFor="email">Correo</label><input id="email" name="email" type="email" className="input" style={input} autoComplete="username" autoCapitalize="none" required disabled={!!now} /></div>
      <div className="field"><label htmlFor="password">Contraseña nueva</label><input id="password" name="password" type="password" className="input" style={input} autoComplete="new-password" minLength={8} required disabled={!!now} /><span className="xs muted">Mínimo 8 caracteres</span></div>
      {now && <div className="stack" style={{ gap: 6 }}><div className="progress"><div style={{ width: `${pct}%` }} /></div><span className="small muted" role="status">{now}…</span></div>}
      {err && <span className="error" role="alert">{err}</span>}
      <button className="btn" disabled={!!now}>{now ? "No cierres la app" : "Llevar mis datos"}</button>
    </form>
  );
}
