"use client";
import { useRef, useState } from "react";
import BoardEditor from "./BoardEditor";
import { TaskError, Working, useTask } from "./TaskProgress";
import type { Task } from "@/lib/coach/tasks";
import type { Exercise } from "@/lib/exercises";

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file);
  } catch {
    // Plan B para formatos que createImageBitmap no abre en algunos iPhone
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  }
}

async function resize(file: File, max: number, quality: number): Promise<string> {
  const img = await loadImage(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
}

/** Con mala cobertura, o si se cambia de app justo al subirla, se reintenta al volver. */
async function send(body: string): Promise<Response> {
  for (let i = 0; ; i++) {
    try { return await fetch("/api/board", { method: "POST", headers: { "Content-Type": "application/json" }, body }); }
    catch (e) {
      if (i >= 3) throw new Error("Sin conexión. Prueba otra vez.", { cause: e });
      await new Promise<void>((ok) => { const go = () => { if (document.hidden) return; document.removeEventListener("visibilitychange", go); setTimeout(ok, 1500); }; document.addEventListener("visibilitychange", go); go(); });
    }
  }
}

export default function BoardUpload({ id, hasBoard, catalog, task }: { id: number; hasBoard: boolean; catalog: Exercise[]; task?: Task | null }) {
  const [now, setNow] = useState<Task | null>(task?.tipo === "pizarra" ? task : null);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reading = now?.estado === "leyendo", review = now?.estado === "leida";
  useTask(id, reading || review, (t) => {
    // Ya revisando: solo se avisa de que sigue delante, no se toca lo que esté escribiendo
    if (review) return;
    if (!t || t.estado === "analizando") window.location.reload(); else if (t.estado !== "leyendo") setNow(t);
  });
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      const [image, thumb] = await Promise.all([resize(f, 1600, 0.82), resize(f, 480, 0.6)]);
      const res = await send(JSON.stringify({ id, image, thumb }));
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido subir la foto");
      setNow({ estado: "leyendo", tipo: "pizarra", at: "", intentos: 1 });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const discard = async () => { await fetch(`/api/board?id=${id}`, { method: "DELETE" }).catch(() => null); setNow(null); };
  if (review && now) return <BoardEditor id={id} initial={now.partes} notas={now.notas} catalog={catalog} thumb={now.thumb ?? undefined} review onCancel={discard} />;
  if (reading) return <Working text="Leyendo la pizarra…" />;
  if (now?.estado === "error") return <TaskError id={id} task={now} />;
  return (
    <div className="stack">
      <input ref={input} type="file" accept="image/*" className="sr-only" id={`board-${id}`} onChange={(e) => onFile(e.target.files?.[0])} />
      <label htmlFor={`board-${id}`} className={`btn ${hasBoard ? "secondary small" : ""}`} style={{ cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, pointerEvents: busy ? "none" : "auto" }}>
        {busy ? "Subiendo la foto…" : hasBoard ? "Cambiar foto" : "Añadir foto"}
      </label>
      {err && <span className="error">{err}</span>}
    </div>
  );
}
