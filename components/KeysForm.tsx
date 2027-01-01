"use client";
import { useCallback, useEffect, useState } from "react";
import { CLAVES_ICU, WATCHES, findWatch, type Gets, type Watch } from "@/lib/watches";

interface Check { key: string; label: string; ok: boolean; optional?: boolean; info: string }
type What = "garmin" | "reloj" | "ia" | "intervals";
const input = { fontSize: 16 };

/** **negrita** y [texto](enlace), nada más. */
const Rich = ({ t }: { t: string }) => <>{t.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((x, i) => {
  const link = x.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
  return link ? <a key={i} href={link[2]} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>{link[1]}</a> : x.startsWith("**") ? <b key={i}>{x.slice(2, -2)}</b> : x;
})}</>;

const IA = ["Entra en [aistudio.google.com](https://aistudio.google.com/apikey) con tu cuenta de Google. No requiere suscripción.", "Pulsa **Create API key** y copia la clave."];
const ENVIO = ["Crea una cuenta gratuita en [intervals.icu](https://intervals.icu).", "En **Settings → Connections**, conecta **Garmin** y marca **Upload planned workouts**.", CLAVES_ICU];

/** Conectar reloj, entrenador y envío al reloj. Cada clave se comprueba antes de guardarla. */
export default function KeysForm({ onReady }: { onReady?: (ok: boolean) => void }) {
  const [checks, setChecks] = useState<Check[] | null>(null), [err, setErr] = useState<string | null>(null);
  const [brand, setBrand] = useState<string | null>(null), [mine, setMine] = useState<string | null>(null);
  const take = useCallback((c: Check[]) => { setChecks(c); onReady?.(["garmin", "ai"].every((k) => c.find((x) => x.key === k)?.ok || (k === "ai" && /cupo/.test(c.find((x) => x.key === k)?.info ?? "")))); }, [onReady]);
  const load = useCallback(async () => {
    setErr(null);
    try { const r = await fetch("/api/claves", { cache: "no-store" }), j = await r.json(); if (!r.ok) throw new Error(j.error || `Error ${r.status}`); setMine(j.reloj ?? null); take(j.checks); } catch (e) { setErr((e as Error).message); }
  }, [take]);
  useEffect(() => { load(); }, [load]);
  if (err) return <section className="card"><span className="error">{err}</span><button type="button" className="btn secondary" onClick={load}>Volver a comprobar</button></section>;
  if (!checks) return <section className="card"><span className="small muted">Comprobando…</span></section>;
  const by = (k: string) => checks.find((c) => c.key === k), watch = by("garmin"), usesIcu = /Intervals/.test(watch?.label ?? ""), chosen = findWatch(brand);
  return (
    <>
      <Box title={mine && watch?.ok ? `Reloj · ${findWatch(mine)?.name ?? ""}` : "Reloj"} check={watch}>
        {(open) => <>
          <div className="watch-grid" role="group" aria-label="Marca del reloj">
            {WATCHES.map((w) => <button key={w.id} type="button" className={`watch-pick${brand === w.id ? " on" : ""}`} aria-pressed={brand === w.id} onClick={() => setBrand(w.id)}>{w.name}</button>)}
          </div>
          {chosen && <>
            <Expect w={chosen} />
            <KeyInput key={chosen.id} what={chosen.id === "garmin" ? "garmin" : "reloj"} marca={chosen.id} steps={chosen.id === "garmin" ? chosen.steps : [...chosen.steps, CLAVES_ICU]} withId={chosen.id !== "garmin"} onSaved={(c) => { setMine(chosen.id); take(c); open(false); }} />
          </>}
        </>}
      </Box>
      <Box title="Entrenador" check={by("ai")}>{(open) => <KeyInput what="ia" steps={IA} onSaved={(c) => { take(c); open(false); }} />}</Box>
      {!usesIcu && watch?.ok && <Box title="Envío de sesiones al reloj" check={by("intervals")} optional>{(open) => <KeyInput what="intervals" steps={ENVIO} withId onSaved={(c) => { take(c); open(false); }} />}</Box>}
    </>
  );
}

/** Qué llega de ese reloj y qué no, antes de ponerse a conectarlo. */
function Expect({ w }: { w: Watch }) {
  const word: Record<Gets, string> = { si: "Sí", parcial: "Depende", no: "No" }, color: Record<Gets, string> = { si: "var(--ok)", parcial: "var(--body)", no: "var(--muted)" };
  const row = (k: string, v: Gets) => <div className="between small" key={k}><span className="muted">{k}</span><b style={{ color: color[v] }}>{word[v]}</b></div>;
  return (
    <div className="watch-info">
      {row("Entrenos realizados", w.entrenos)}{row("Sueño y recuperación", w.recuperacion)}{row("Sesiones en el reloj", w.sesiones)}
      {w.note && <p className="small" style={{ margin: "4px 0 0", lineHeight: 1.45 }}>{w.note}</p>}
    </div>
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

function KeyInput({ what, steps, marca, withId, onSaved }: { what: What; steps: string[]; marca?: string; withId?: boolean; onSaved: (c: Check[]) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/claves", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ que: what, clave: f.get("clave"), id: f.get("id"), marca }) }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      onSaved(j.checks);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="stack-md" style={{ gap: 12 }}>
      <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>{steps.map((t) => <li key={t}><Rich t={t} /></li>)}</ol>
      {withId && <div className="field"><label htmlFor={`id-${what}`}>Athlete ID</label><input id={`id-${what}`} name="id" className="input" style={input} autoCapitalize="none" autoComplete="off" placeholder="i123456" required /></div>}
      <div className="field"><label htmlFor={`clave-${what}`}>{withId ? "API Key" : "Clave"}</label><input id={`clave-${what}`} name="clave" type="password" className="input" style={input} autoCapitalize="none" autoComplete="off" required /></div>
      {err && <span className="error" role="alert">{err}</span>}
      <button className="btn" disabled={busy}>{busy ? "Comprobando…" : "Conectar"}</button>
    </form>
  );
}
