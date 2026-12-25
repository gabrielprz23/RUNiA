"use client";
import { useLayoutEffect, useRef } from "react";

/** Caja de texto que crece con lo que escribes; al llegar al máximo, se desplaza por dentro. */
export default function AutoTextarea({ value, max = 220, style, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string; max?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      const h = el.scrollHeight;
      el.style.height = `${Math.min(h, max)}px`;
      el.style.overflowY = h > max ? "auto" : "hidden";
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value, max]);
  return <textarea ref={ref} rows={1} value={value} style={{ resize: "none", ...style }} {...rest} />;
}
