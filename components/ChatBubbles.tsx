"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import AutoTextarea from "./AutoTextarea";
import { Typing } from "./ChatLive";

const EDIT_EVENT = "runia:editing";

/** Copiar el mensaje del entrenador (sin los ** de las negritas). */
export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    const plain = text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
    try {
      await navigator.clipboard.writeText(plain);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = plain; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* nada */ }
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <button type="button" onClick={copy} aria-label="Copiar mensaje" className="bubble-act">
      {done ? (
        <span className="xs">Copiado</span>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" />
        </svg>
      )}
    </button>
  );
}

/** Oculta los mensajes que van detrás del que estás corrigiendo (el entrenador los va a rehacer). */
export function HideAfterEdit({ id, children }: { id: number; children: React.ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setHidden((e as CustomEvent<number | null>).detail != null && id > ((e as CustomEvent<number>).detail));
    window.addEventListener(EDIT_EVENT, on);
    return () => window.removeEventListener(EDIT_EVENT, on);
  }, [id]);
  return hidden ? null : <>{children}</>;
}

/** Tu último mensaje: con el lápiz lo corriges y el entrenador responde de nuevo. */
export function EditableUserBubble({ id, content, time, edited, children }: { id: number; content: string; time: string; edited?: boolean; children?: React.ReactNode }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(content);
  const [posting, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const sending = posting || refreshing;
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    const msg = text.trim();
    if (!msg || msg === content.trim()) { setEditing(false); setText(content); return; }
    setSending(true); setErr(null); setEditing(false);
    window.dispatchEvent(new CustomEvent(EDIT_EVENT, { detail: id }));
    try {
      const r = await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: msg, editId: id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      startRefresh(() => router.refresh());
    } catch (e) {
      setErr((e as Error).message);
      window.dispatchEvent(new CustomEvent(EDIT_EVENT, { detail: null }));
    } finally {
      setSending(false);
    }
  };

  if (editing) {
    return (
      <div className="bubble user-b" style={{ width: "85%", display: "flex", flexDirection: "column", gap: 8 }}>
        <AutoTextarea
          value={text}
          max={360}
          onChange={(e) => setText(e.target.value)}
          autoFocus
          style={{ font: "inherit", fontSize: 16, lineHeight: 1.45, color: "inherit", background: "rgba(255,255,255,.14)", border: 0, borderRadius: 10, padding: "8px 10px", width: "100%", outline: "none" }}
        />
        <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="bubble-btn" onClick={() => { setEditing(false); setText(content); }}>Cancelar</button>
          <button type="button" className="bubble-btn solid" onClick={save}>Enviar</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="bubble user-b">
        {children}
        {sending ? text : content}
        <div className="bubble-foot">
          <span>{edited && !sending ? "editado · " : ""}{time}</span>
        </div>
      </div>
      {!sending && (
        <div className="bubble-tools mine">
          <button type="button" onClick={() => setEditing(true)} aria-label="Editar mensaje" className="bubble-act">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>
        </div>
      )}
      {sending && <div className="bubble coach-b"><Typing /></div>}
      {err && <span className="xs error" style={{ alignSelf: "flex-end" }}>{err}</span>}
    </>
  );
}
