"use client";
import { useRef, useState } from "react";
import BoardEditor from "./BoardEditor";
import type { BoardPart } from "@/lib/board";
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

export default function BoardUpload({ id, hasBoard, catalog }: { id: number; hasBoard: boolean; catalog: Exercise[] }) {
  const [draft, setDraft] = useState<{ partes: BoardPart[]; notas: string | null; thumb: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      const [image, thumb] = await Promise.all([resize(f, 1600, 0.82), resize(f, 480, 0.6)]);
      const res = await fetch("/api/board", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, image, preview: true }) });
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido leer la pizarra");
      setDraft({ partes: data.partes || [], notas: data.notas ?? null, thumb });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  if (draft) {
    return <BoardEditor id={id} initial={draft.partes} notas={draft.notas} catalog={catalog} thumb={draft.thumb} onCancel={() => setDraft(null)} />;
  }
  return (
    <div className="stack">
      <input ref={input} type="file" accept="image/*" className="sr-only" id={`board-${id}`} onChange={(e) => onFile(e.target.files?.[0])} />
      <label htmlFor={`board-${id}`} className={`btn ${hasBoard ? "secondary small" : ""}`} style={{ cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, pointerEvents: busy ? "none" : "auto" }}>
        {busy ? "Leyendo la pizarra…" : hasBoard ? "Cambiar foto" : "Añadir foto"}
      </label>
      {err && <span className="error">{err}</span>}
    </div>
  );
}
