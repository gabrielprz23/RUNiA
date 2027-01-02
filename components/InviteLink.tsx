"use client";
import { useState } from "react";
import { invite, resetLink } from "@/app/perfil/personas/actions";

/** Crea un enlace y lo comparte (o lo copia). El enlace solo se ve aquí, una vez. */
export default function InviteLink({ cuenta }: { cuenta?: string }) {
  const [url, setUrl] = useState<string | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null), [nota, setNota] = useState("");
  const make = async () => {
    setBusy(true); setMsg(null);
    try { setUrl(window.location.origin + (cuenta ? await resetLink(cuenta) : await invite(nota))); setNota(""); } catch { setMsg("No se ha podido crear"); } finally { setBusy(false); }
  };
  const share = async () => {
    if (!url) return;
    if (navigator.share) { try { await navigator.share({ url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    await navigator.clipboard?.writeText(url).then(() => setMsg("Copiado"), () => null);
  };
  if (url) return (
    <div className="stack" style={{ gap: 8 }}>
      <input className="input xs" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Enlace" style={{ fontSize: 16 }} />
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn small" onClick={share}>Compartir</button><button type="button" className="btn small secondary" onClick={() => setUrl(null)}>Hecho</button></div>
      <span className="xs muted">{msg ?? (cuenta ? "Vale 2 días y un solo uso." : "Vale 14 días y para una sola persona.")}</span>
    </div>
  );
  if (cuenta) return <button type="button" className="link-btn" onClick={make} disabled={busy}>{busy ? "Creando…" : msg ?? "Ha olvidado su contraseña"}</button>;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="field"><label htmlFor="nota">Nombre</label><input id="nota" className="input" style={{ fontSize: 16 }} value={nota} onChange={(e) => setNota(e.target.value)} maxLength={60} /></div>
      <button type="button" className="btn" onClick={make} disabled={busy || !nota.trim()}>{busy ? "Creando…" : "Crear invitación"}</button>
      {msg && <span className="error">{msg}</span>}
    </div>
  );
}
