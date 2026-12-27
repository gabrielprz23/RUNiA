"use client";
import { useEffect, useState } from "react";

/** Si la ha abierto en el navegador: primero, a la pantalla de inicio (en iPhone la app instalada guarda su propia sesión). */
export default function InstallHint() {
  const [show, setShow] = useState<"ios" | "android" | null>(null);
  useEffect(() => {
    const app = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    if (!app) setShow(/iPhone|iPad/.test(navigator.userAgent) ? "ios" : /Android/.test(navigator.userAgent) ? "android" : null);
  }, []);
  if (!show) return null;
  return (
    <section className="card" style={{ gap: 6 }}>
      <b>Ponla en tu móvil</b>
      <span className="small muted" style={{ lineHeight: 1.5 }}>{show === "ios" ? "En Safari, pulsa Compartir → Añadir a pantalla de inicio. Ábrela desde el icono, entra con tu correo y sigue allí." : "En Chrome, menú ⋮ → Añadir a pantalla de inicio. Ábrela desde el icono y sigue allí."}</span>
    </section>
  );
}
