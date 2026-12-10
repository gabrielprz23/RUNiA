"use client";
import { useEffect } from "react";

// Si una pantalla falla al cargar, mensaje en español y botón para reintentar
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="screen" style={{ justifyContent: "center", minHeight: "70dvh" }}>
      <section className="card">
        <h1 className="h3 display">Algo no ha cargado bien</h1>
        <p className="body">Suele pasar si la conexión ha fallado un momento. Vuelve a intentarlo.</p>
        <div className="row">
          <button className="btn" onClick={() => window.location.reload()}>Recargar</button>
          <button className="btn secondary" onClick={() => reset()}>Reintentar</button>
        </div>
      </section>
    </main>
  );
}
