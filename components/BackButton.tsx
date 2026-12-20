"use client";
import { useRouter } from "next/navigation";
import { IconBack } from "./icons";

/** Volver a la pantalla de la que vienes (si se llegó desde dentro de la app); si no, a `fallback`. */
export default function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label="Volver"
      onClick={() => {
        // Si se abrió directamente aquí (p. ej. desde una notificación) no hay a dónde volver
        if (window.history.length > 1) router.back();
        else router.push(fallback);
      }}
    >
      <IconBack />
    </button>
  );
}
