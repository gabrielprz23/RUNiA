"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";

/** Botones bajo una propuesta del entrenador: hacerlo como propone o como pidió el atleta. */
export default function ProposalButtons({ id, status, hasAsked }: { id: number | string; status: "pending" | "alt" | "asked"; hasAsked: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"alt" | "asked" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (status !== "pending") {
    return (
      <div className="inset" style={{ background: "var(--accent-soft)", alignSelf: "flex-start", maxWidth: "85%" }}>
        <span className="label" style={{ color: "var(--accent-ink)" }}>{status === "alt" ? "Hecho como propuso tu entrenador" : hasAsked ? "Hecho como pediste" : "Plan sin cambios"}</span>
        <Link href="/plan" className="small" style={{ fontWeight: 600 }}>Ver el plan →</Link>
      </div>
    );
  }

  const choose = async (choice: "alt" | "asked") => {
    setBusy(choice);
    setErr(null);
    try {
      const res = await fetch("/api/coach/proposal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, choice }) });
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido aplicar");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  };

  return (
    <div className="stack" style={{ gap: 6, alignSelf: "flex-start", maxWidth: "85%" }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn small" disabled={!!busy} onClick={() => choose("alt")}>{busy === "alt" ? "Aplicando…" : "Hazlo así"}</button>
        <button type="button" className="btn small secondary" disabled={!!busy} onClick={() => choose("asked")}>{busy === "asked" ? "Aplicando…" : hasAsked ? "Prefiero lo que dije" : "Déjalo como está"}</button>
      </div>
      {err && <span className="error xs">{err}</span>}
    </div>
  );
}
