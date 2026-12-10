"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { IconSend } from "./icons";
import { readAsDataUrl, resizeImage } from "./image-resize";

export interface Attachment { name: string; mimeType: string; base64: string; thumb: string | null }

const MAX_PDF = 3 * 1024 * 1024; // el límite de subida es ~4,5 MB y el base64 ocupa un tercio más

/** Caja de texto fija abajo para hablar con el entrenador, con opción de adjuntar una foto o un PDF. */
export default function Composer({ placeholder, goToChat = false }: { placeholder: string; goToChat?: boolean }) {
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

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = text.trim() || (file ? (file.mimeType === "application/pdf" ? "Te adjunto este archivo." : "Te adjunto esta foto.") : "");
    if (!message || busy || preparing) return;
    setBusy(true);
    setErr(null);
    window.dispatchEvent(new CustomEvent("runia:sending", { detail: file ? `📎 ${message}` : message }));
    try {
      const res = await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, attachment: file }) });
      const data = await res.json().catch(() => ({ error: res.status === 504 ? "Ha tardado demasiado. Prueba otra vez." : res.status === 413 ? "El archivo es demasiado grande." : `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido enviar");
      setText("");
      setFile(null);
      if (goToChat) router.push("/entrenador");
      else router.refresh();
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
      window.dispatchEvent(new CustomEvent("runia:sent"));
    }
  };

  return (
    <form className="composer" onSubmit={send} style={file || preparing ? { flexWrap: "wrap" } : undefined}>
      {(file || preparing) && (
        <div className="row" style={{ flexBasis: "100%", gap: 8, padding: "2px 4px 6px", alignItems: "center" }}>
          {file?.thumb ? <img src={file.thumb} alt="" style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 8 }} /> : <span aria-hidden="true" style={{ fontSize: 22 }}>📄</span>}
          <span className="small" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{preparing ? "Preparando…" : file?.name}</span>
          {file && !busy && <button type="button" className="link-btn" aria-label="Quitar adjunto" onClick={() => setFile(null)} style={{ color: "var(--muted)", fontSize: 18 }}>×</button>}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" className="attach" aria-label="Adjuntar foto o archivo" disabled={busy || preparing} onClick={() => fileRef.current?.click()}
        style={{ flex: "none", width: 38, height: 38, borderRadius: "50%", border: 0, background: "transparent", color: "var(--muted)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l9.2-9.2a3.7 3.7 0 015.2 5.2l-9.2 9.2a1.8 1.8 0 01-2.6-2.6l8.5-8.5" />
        </svg>
      </button>
      <label htmlFor="composer-input" className="sr-only">{placeholder}</label>
      <input id="composer-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={err ?? (file ? "Añade un mensaje (opcional)…" : placeholder)} disabled={busy} autoComplete="off" style={{ minWidth: 0, flex: 1 }} />
      <button className="send" type="submit" disabled={busy || preparing || (!text.trim() && !file)} aria-label="Enviar">
        <IconSend />
      </button>
    </form>
  );
}
