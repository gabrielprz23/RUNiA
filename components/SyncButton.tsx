"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconSync } from "./icons";

export default function SyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al sincronizar");
      setMsg(data.nuevas ? `${data.nuevas} actividad${data.nuevas > 1 ? "es" : ""} nueva${data.nuevas > 1 ? "s" : ""}` : "Todo al día");
      if (data.errores?.length) console.warn(data.errores);
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 4000);
    }
  };
  return (
    <div style={{ position: "relative" }}>
      <button className="icon-btn" onClick={run} disabled={busy} aria-label="Sincronizar con Garmin">
        <IconSync className={busy ? "spin" : undefined} />
      </button>
      {msg && (
        <span role="status" className="xs" style={{ position: "absolute", right: 0, top: 50, whiteSpace: "nowrap", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "6px 10px", zIndex: 5 }}>
          {msg}
        </span>
      )}
    </div>
  );
}
