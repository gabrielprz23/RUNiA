"use client";
import { useEffect, useState } from "react";

/** Muestra tu mensaje y "escribiendo…" mientras el entrenador responde. */
export default function PendingBubble() {
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    const onSend = (e: Event) => setPending((e as CustomEvent<string>).detail);
    const onSent = () => setPending(null);
    window.addEventListener("runia:sending", onSend);
    window.addEventListener("runia:sent", onSent);
    return () => {
      window.removeEventListener("runia:sending", onSend);
      window.removeEventListener("runia:sent", onSent);
    };
  }, []);
  useEffect(() => {
    if (pending) window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  }, [pending]);
  if (!pending) return null;
  return (
    <>
      <div className="bubble user-b">{pending}</div>
      <div className="bubble coach-b muted">Escribiendo…</div>
    </>
  );
}
