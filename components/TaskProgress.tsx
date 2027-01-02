"use client";
import { useEffect, useRef, useState } from "react";
import type { Task } from "@/lib/coach/tasks";

/** Pregunta al servidor cómo va (solo con la app delante). */
export function useTask(id: number, on: boolean, onChange: (t: Task | null) => void) {
  const cb = useRef(onChange);
  useEffect(() => { cb.current = onChange; });
  useEffect(() => {
    if (!on) return;
    let alive = true, busy = false;
    const ask = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const r = await fetch(`/api/board?id=${id}`, { cache: "no-store" });
        if (r.ok && alive) cb.current((await r.json()).tarea ?? null);
      } catch { /* sin cobertura: se vuelve a preguntar */ } finally { busy = false; }
    };
    ask();
    const t = setInterval(ask, 3000);
    document.addEventListener("visibilitychange", ask);
    return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", ask); };
  }, [id, on]);
}

export function Working({ text }: { text: string }) {
  return (
    <div className="card tight" role="status" style={{ gap: 4 }}>
      <b className="small">{text}</b>
      <span className="xs muted">Puedes salir de la app. Si tienes las notificaciones activadas, recibirás un aviso al terminar.</span>
    </div>
  );
}

/** «Analizando…»: cuando termina, recarga con el análisis nuevo. */
export default function TaskProgress({ id }: { id: number }) {
  const [err, setErr] = useState<Task | null>(null);
  useTask(id, !err, (t) => { if (!t || t.estado === "leida") window.location.reload(); else if (t.estado === "error") setErr(t); });
  return err ? <TaskError id={id} task={err} /> : <Working text="Analizando el entreno…" />;
}

export function TaskError({ id, task }: { id: number; task: Task }) {
  const [busy, setBusy] = useState(false);
  const again = async () => {
    setBusy(true);
    await fetch(`/api/board?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (task.tipo === "analisis") await fetch("/api/coach/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    window.location.reload();
  };
  return (
    <div className="card tight" role="alert" style={{ gap: 8 }}>
      <span className="error">{task.error}</span>
      {task.intentos < 3 && <span className="xs muted">Se volverá a intentar automáticamente.</span>}
      <button type="button" className="btn small secondary" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={again}>{task.tipo === "analisis" ? "Reintentar ahora" : "Elegir otra foto"}</button>
    </div>
  );
}
