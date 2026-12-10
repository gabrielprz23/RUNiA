"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Botón que le manda una petición concreta al entrenador y abre el chat. */
export default function AskCoachButton({ label, message, secondary = true }: { label: string; message: string; secondary?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
      router.push("/entrenador");
    } finally {
      setBusy(false);
    }
  };
  return <button className={`btn small ${secondary ? "secondary" : ""}`} onClick={go} disabled={busy}>{busy ? "Preparándolo…" : label}</button>;
}
