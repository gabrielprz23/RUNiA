"use client";
import { useEffect } from "react";
import { APP_NAME } from "@/lib/brand";
import { HOME } from "@/lib/multi/moved";

/** La app ha cambiado de dirección. En el navegador se va solo; desde el icono antiguo hay que instalar la nueva. */
export default function NewAddress({ to = HOME, auto = true }: { to?: string; auto?: boolean }) {
  useEffect(() => {
    const app = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    if (auto && !app) window.location.replace(to + (window.location.pathname === "/direccion" ? "/" : window.location.pathname));
  }, [to, auto]);
  return (
    <main className="screen no-tabs" style={{ justifyContent: "center", minHeight: "100dvh" }}>
      <section className="card">
        <h1 className="h3 display">{APP_NAME} tiene nueva dirección</h1>
        <p className="body small" style={{ margin: 0 }}>Tus datos están allí. Ábrela en el navegador, añádela a la pantalla de inicio y elimina este icono.</p>
        <b className="small" style={{ overflowWrap: "anywhere", userSelect: "all" }}>{to.replace(/^https?:\/\//, "")}</b>
        <a className="btn" href={to} target="_blank" rel="noreferrer">Abrir</a>
      </section>
    </main>
  );
}
