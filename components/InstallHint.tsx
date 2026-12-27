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
      <b>Instalación en el móvil</b>
      <span className="small muted" style={{ lineHeight: 1.5 }}>{show === "ios" ? "En Safari: Compartir → Añadir a pantalla de inicio. Continúa la configuración desde la app instalada." : "En Chrome: menú ⋮ → Añadir a pantalla de inicio. Continúa la configuración desde la app instalada."}</span>
    </section>
  );
}
