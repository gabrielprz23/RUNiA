"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import AutoTextarea from "./AutoTextarea";
import { MAX_VOICE_S, useVoice } from "./useVoice";
import { IconCheck, IconMic, IconSend, IconX } from "./icons";
import { readAsDataUrl, resizeImage } from "./image-resize";

export interface Attachment { name: string; mimeType: string; base64: string; thumb: string | null }

const MAX_PDF = 3 * 1024 * 1024; // el límite de subida es ~4,5 MB y el base64 ocupa un tercio más

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Caja fija abajo para hablar con el entrenador: texto, mensaje de voz, foto o PDF. */
export default function Composer({ placeholder, goToChat = false, waiting = false }: { placeholder: string; goToChat?: boolean; /** El entrenador está contestando: se puede escribir, pero no enviar todavía. */ waiting?: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<Attachment | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    setPreparing(true);
    try {
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
        if (f.size > MAX_PDF) throw new Error("El PDF es muy grande (máx. 3 MB)");
        const url = await readAsDataUrl(f);
        setFile({ name: f.name, mimeType: "application/pdf", base64: url.split(",")[1], thumb: null });
      } else {
        const [big, small] = await Promise.all([resizeImage(f, 1600, 0.82), resizeImage(f, 360, 0.7)]);
        setFile({ name: f.name || "foto.jpg", mimeType: "image/jpeg", base64: big.split(",")[1], thumb: small });
      }
    } catch (e) {
      setErr((e as Error).message || "No se ha podido adjuntar");
    } finally {
      setPreparing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const sendMessage = useCallback(async (raw: string, attachment: Attachment | null) => {
    const message = raw.trim() || (attachment ? (attachment.mimeType === "application/pdf" ? "Te adjunto este archivo." : "Te adjunto esta foto.") : "");
    if (!message) return;
    let sent: number | null = null;
    setBusy(true);
    setErr(null);
    setText(""); // ya se ve en la conversación; si falla, vuelve a la caja
    window.dispatchEvent(new CustomEvent("runia:sending", { detail: attachment ? `📎 ${message}` : message }));
    try {
      const res = await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, attachment }) });
      const data = await res.json().catch(() => ({ error: res.status === 504 ? "Ha tardado demasiado. Prueba otra vez." : res.status === 413 ? "El archivo es demasiado grande." : `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido enviar");
      setFile(null);
      sent = Number(data.id); // la respuesta se está escribiendo en el servidor: el chat va preguntando (ChatLive)
      if (goToChat) router.push("/entrenador");
      else router.refresh();
    } catch (e2) {
      setText(raw);
      setErr(e2 instanceof TypeError ? "Sin conexión. Prueba otra vez." : (e2 as Error).message);
    } finally {
      setBusy(false);
      window.dispatchEvent(new CustomEvent("runia:sent", { detail: sent }));
    }
  }, [goToChat, router]);

  const onVoice = useCallback((t: string, now: boolean) => { if (now) sendMessage(t, null); else setText(t); }, [sendMessage]);
  const voice = useVoice(onVoice);

  const send = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || waiting || preparing || (!text.trim() && !file)) return;
    sendMessage(text, file);
  };

  // Al crecer la caja, la página deja más hueco abajo para que no tape lo último
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const el = formRef.current, root = document.documentElement;
    if (!el) return;
    let base = 0;
    const ro = new ResizeObserver(() => {
      const h = el.offsetHeight;
      base = base ? Math.min(base, h) : h;
      const atEnd = window.innerHeight + window.scrollY >= document.body.scrollHeight - 40;
      root.style.setProperty("--composer-extra", `${h - base}px`);
      if (atEnd && !goToChat) window.scrollTo({ top: document.body.scrollHeight });
    });
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--composer-extra"); };
  }, [goToChat]);

  const notice = err ?? voice.err;
  const talking = voice.state !== "idle";

  return (
    <form ref={formRef} className="composer" onSubmit={send} style={file || preparing || notice ? { flexWrap: "wrap" } : undefined}>
      {notice && (
        <div className="row" role="alert" style={{ flexBasis: "100%", gap: 8, padding: "4px 4px 2px 8px", alignItems: "flex-start" }}>
          <span className="small error" style={{ flex: 1, minWidth: 0 }}>{notice}</span>
          {voice.state === "failed"
            ? <button type="button" className="link-btn" onClick={() => voice.retry()}>Reintentar</button>
            : <button type="button" className="link-btn" aria-label="Cerrar aviso" onClick={() => { setErr(null); voice.clearErr(); }} style={{ color: "var(--muted)" }}><IconX /></button>}
        </div>
      )}
      {(file || preparing) && (
        <div className="row" style={{ flexBasis: "100%", gap: 8, padding: "2px 4px 6px", alignItems: "center" }}>
          {file?.thumb ? <img src={file.thumb} alt="" style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 8 }} /> : <span aria-hidden="true" style={{ fontSize: 22 }}>📄</span>}
          <span className="small" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{preparing ? "Preparando…" : file?.name}</span>
          {file && !busy && <button type="button" className="link-btn" aria-label="Quitar adjunto" onClick={() => setFile(null)} style={{ color: "var(--muted)", fontSize: 18 }}>×</button>}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {talking ? (
        <>
          <button type="button" className="round" aria-label="Descartar audio" onClick={voice.cancel}><IconX size={18} /></button>
          <div className="row" style={{ flex: 1, minWidth: 0, gap: 10, height: 44 }}>
            {voice.state === "recording" ? (
              <>
                <span className="small" role="timer" style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", flex: "none", color: voice.seconds >= MAX_VOICE_S - 20 ? "var(--danger)" : undefined }}>{mmss(voice.seconds)}</span>
                <span className="voice-bars" aria-hidden="true">{voice.levels.map((l, i) => <i key={i} style={{ height: `${Math.max(8, l * 100)}%` }} />)}</span>
              </>
            ) : <span className={`small muted${voice.state === "working" ? " pulse" : ""}`}>{voice.state === "working" ? "Transcribiendo…" : `Audio de ${mmss(voice.seconds)}`}</span>}
          </div>
          {voice.state === "recording" && (
            <>
              <button type="button" className="round" aria-label="Pasar a texto y revisar" onClick={() => voice.stop(false)}><IconCheck size={18} /></button>
              <button type="button" className="send" aria-label="Enviar audio" onClick={() => voice.stop(true)}><IconSend /></button>
            </>
          )}
        </>
      ) : (<>
      <button type="button" className="attach" aria-label="Adjuntar foto o archivo" disabled={busy || preparing} onClick={() => fileRef.current?.click()}
        style={{ flex: "none", width: 38, height: 38, borderRadius: "50%", border: 0, background: "transparent", color: "var(--muted)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l9.2-9.2a3.7 3.7 0 015.2 5.2l-9.2 9.2a1.8 1.8 0 01-2.6-2.6l8.5-8.5" />
        </svg>
      </button>
      <label htmlFor="composer-input" className="sr-only">{placeholder}</label>
      <AutoTextarea id="composer-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={file ? "Añade un mensaje (opcional)…" : placeholder} autoComplete="off"
        onKeyDown={(e) => {
          // En el ordenador, Intro envía; en el móvil, salto de línea (se envía con el botón)
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); }
        }} />
      {!text.trim() && !file && !busy ? (
        <button key="mic" type="button" className="send" aria-label="Grabar un mensaje de voz" disabled={preparing || waiting} onClick={() => { setErr(null); voice.start(); }}><IconMic /></button>
      ) : (
        <button key="send" className="send" type="submit" disabled={busy || waiting || preparing} aria-label="Enviar"><IconSend /></button>
      )}
      </>)}
    </form>
  );
}
