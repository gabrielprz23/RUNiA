"use client";
import { useEffect, useRef } from "react";

/** Baja al final del chat al entrar y cada vez que llega un mensaje nuevo. */
export default function ScrollToBottom({ last }: { last?: string | number }) {
  const first = useRef(true);
  useEffect(() => {
    const go = () => window.scrollTo({ top: document.body.scrollHeight, behavior: first.current ? "auto" : "smooth" });
    // espera a que se pinte la respuesta (y los botones de propuesta, si los hay)
    const t = setTimeout(go, first.current ? 0 : 80);
    first.current = false;
    return () => clearTimeout(t);
  }, [last]);
  return null;
}
