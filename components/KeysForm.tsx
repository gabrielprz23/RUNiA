"use client";
import { useCallback, useEffect, useState } from "react";

interface Check { key: string; label: string; ok: boolean; optional?: boolean; info: string }
type What = "garmin" | "reloj" | "ia" | "intervals";
const input = { fontSize: 16 };
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>{children}</a>;

const HOW: Record<What, React.ReactNode> = {
  garmin: <><li>Entra en <A href="https://connect.garmin.com">connect.garmin.com</A>, preferiblemente desde un ordenador.</li><li>Busca <b>Personal API Key</b> y pulsa <b>Create Key</b>.</li><li>Selecciona 1 año de caducidad y copia la clave. Solo se muestra una vez.</li></>,
  reloj: <><li>Crea una cuenta en <A href="https://intervals.icu">intervals.icu</A> y conecta tu reloj en <b>Settings → Connections</b>.</li><li>En <b>Settings → Developer Settings</b>, copia tu <b>Athlete ID</b> y crea una <b>API Key</b>.</li></>,
  ia: <><li>Entra en <A href="https://aistudio.google.com/apikey">aistudio.google.com</A> con tu cuenta de Google. No requiere suscripción.</li><li>Pulsa <b>Create API key</b> y copia la clave.</li></>,
  intervals: <><li>Crea una cuenta en <A href="https://intervals.icu">intervals.icu</A> y, en <b>Settings → Connections</b>, conecta Garmin y permite subir entrenos.</li><li>En <b>Settings → Developer Settings</b>, copia tu <b>Athlete ID</b> y crea una <b>API Key</b>.</li></>,
};

/** Conectar reloj, entrenador y envío al reloj. Cada clave se comprueba antes de guardarla. */
export default function KeysForm({ onReady }: { onReady?: (ok: boolean) => void }) {
  const [checks, setChecks] = useState<Check[] | null>(null), [err, setErr] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const take = useCallback((c: Check[]) => { setChecks(c); onReady?.(["garmin", "ai"].every((k) => c.find((x) => x.key === k)?.ok || (k === "ai" && /cupo/.test(c.find((x) => x.key === k)?.info ?? "")))); }, [onReady]);
  const load = useCallback(async () => {
    setErr(null);
    try { const r = await fetch("/api/claves", { cache: "no-store" }), j = await r.json(); if (!r.ok) throw new Error(j.error || `Error ${r.status}`); take(j.checks); } catch (e) { setErr((e as Error).message); }
  }, [take]);
  useEffect(() => { load(); }, [load]);
  if (err) return <section className="card"><span className="error">{err}</span><button type="button" className="btn secondary" onClick={load}>Volver a comprobar</button></section>;
  if (!checks) return <section className="card"><span className="small muted">Comprobando…</span></section>;
  const by = (k: string) => checks.find((c) => c.key === k), watch = by("garmin"), usesIcu = /Intervals/.test(watch?.label ?? "");
  return (
    <>
      <Box title="Reloj" check={watch}>
        {(open) => <>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className={`btn small ${other ? "secondary" : ""}`} onClick={() => setOther(false)}>Garmin</button>
            <button type="button" className={`btn small ${other ? "" : "secondary"}`} onClick={() => setOther(true)}>Otra marca</button>
          </div>
          <KeyInput key={String(other)} what={other ? "reloj" : "garmin"} withId={other} onSaved={(c) => { take(c); open(false); }} />
        </>}
      </Box>
      <Box title="Entrenador" check={by("ai")}>{(open) => <KeyInput what="ia" onSaved={(c) => { take(c); open(false); }} />}</Box>
      {!usesIcu && watch?.ok && <Box title="Envío de sesiones al reloj" check={by("intervals")} optional>{(open) => <KeyInput what="intervals" withId onSaved={(c) => { take(c); open(false); }} />}</Box>}
    </>
  );
}

function Box({ title, check, optional, children }: { title: string; check?: Check; optional?: boolean; children: (open: (v: boolean) => void) => React.ReactNode }) {
  const [open, setOpen] = useState(!check?.ok && !optional), ok = !!check?.ok;
  return (
    <section className="card" style={{ gap: 12 }}>
      <div className="between">
        <div className="stack" style={{ gap: 2 }}>
          <b>{title}{optional && <span className="muted small" style={{ fontWeight: 400 }}> · opcional</span>}</b>
          <span className="small" style={{ color: ok ? "var(--ok)" : "var(--muted)", fontWeight: ok ? 600 : 400 }}>{check?.info ?? "Sin conectar."}</span>
        </div>
        {(ok || optional) && <button type="button" className="link-btn" onClick={() => setOpen(!open)}>{open ? "Cerrar" : ok ? "Cambiar" : "Conectar"}</button>}
      </div>
      {open && children(setOpen)}
    </section>
  );
}

function KeyInput({ what, withId, onSaved }: { what: What; withId?: boolean; onSaved: (c: Check[]) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/claves", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ que: what, clave: f.get("clave"), id: f.get("id") }) }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      onSaved(j.checks);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="stack-md" style={{ gap: 12 }}>
      <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>{HOW[what]}</ol>
      {withId && <div className="field"><label htmlFor={`id-${what}`}>Athlete ID</label><input id={`id-${what}`} name="id" className="input" style={input} autoCapitalize="none" autoComplete="off" placeholder="i123456" required /></div>}
      <div className="field"><label htmlFor={`clave-${what}`}>{withId ? "API Key" : "Clave"}</label><input id={`clave-${what}`} name="clave" type="password" className="input" style={input} autoCapitalize="none" autoComplete="off" required /></div>
      {err && <span className="error" role="alert">{err}</span>}
      <button className="btn" disabled={busy}>{busy ? "Comprobando…" : "Conectar"}</button>
    </form>
  );
}
