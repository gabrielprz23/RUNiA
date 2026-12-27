"use client";
import { APP_NAME } from "@/lib/brand";
import { useEffect, useState } from "react";

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export default function NotificationsToggle() {
  const [state, setState] = useState<"loading" | "unsupported" | "needs-install" | "off" | "on" | "denied">("loading");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(standalone ? "unsupported" : "needs-install");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const enable = async () => {
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { publicKey } = await (await fetch("/api/push/key")).json();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) throw new Error("No se ha podido guardar");
      setState("on");
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const test = async () => {
    const r = await (await fetch("/api/push/test", { method: "POST" })).json();
    setMsg(r.sent ? "Enviada. Te debería llegar en unos segundos." : "No hay ningún dispositivo suscrito.");
  };

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="between">
        <span className="body">Notificaciones</span>
        {state === "on" ? <button className="btn small secondary" onClick={test}>Probar</button>
          : state === "off" ? <button className="btn small" onClick={enable}>Activar</button>
          : <span className="small muted">{state === "loading" ? "…" : state === "denied" ? "Bloqueadas" : state === "needs-install" ? "Añádela a inicio" : "No disponible"}</span>}
      </div>
      {state === "needs-install" && <span className="xs muted">En iPhone solo funcionan si abres {APP_NAME} desde el icono de la pantalla de inicio (Safari → compartir → Añadir a pantalla de inicio).</span>}
      {state === "denied" && <span className="xs muted">Las has bloqueado. Actívalas en Ajustes del iPhone → Notificaciones → {APP_NAME}.</span>}
      {msg && <span className="xs muted">{msg}</span>}
    </div>
  );
}
