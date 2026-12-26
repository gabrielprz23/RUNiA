"use client";
import "./wrapped.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconX } from "@/components/icons";

/** La primera vez hay que bajar todos los recorridos del año. Se ve el progreso y se abre solo al terminar. */
export default function Preparing({ year, back }: { year: string; back: string }) {
  const router = useRouter(), started = useRef(false);
  const [p, setP] = useState<{ pending: number; total: number } | null>(null), [error, setError] = useState("");
  useEffect(() => {
    if (started.current) return; started.current = true;
    let stop = false;
    const poll = setInterval(async () => { const r = await fetch(`/api/wrapped?a=${year}`).then((x) => x.json()).catch(() => null); if (r?.total && !stop) setP(r); }, 3000);
    (async () => {
      try {
        for (let k = 0; k < 20 && !stop; k++) {
          const res = await fetch(`/api/wrapped?a=${year}`, { method: "POST" }), r = await res.json().catch(() => null);
          if (!res.ok) throw new Error(r?.error || "No se ha podido preparar");
          if (!r.busy && !r.pending) break;
          if (r.busy) await new Promise((x) => setTimeout(x, 8000));
        }
        clearInterval(poll); router.refresh();
      } catch (e) { clearInterval(poll); setError((e as Error).message); }
    })();
    return () => { stop = true; clearInterval(poll); };
  }, [year, router]);
  const done = p ? p.total - p.pending : 0, w = p?.total ? Math.round((done / p.total) * 100) : 4;
  return (
    <div className="wr" style={{ background: "#D4F53C", color: "#0B0B0C" }}>
      <button type="button" className="wr-x" style={{ top: "calc(env(safe-area-inset-top) + 12px)" }} onClick={() => router.push(back)} aria-label="Cerrar"><IconX size={22} /></button>
      <div style={{ position: "absolute", left: 24, right: 24, bottom: "calc(env(safe-area-inset-bottom) + 40px)", display: "flex", flexDirection: "column", gap: 14 }} role="status">
        <h1 style={{ margin: 0, fontSize: 44, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1 }}>Preparando tu año {year}</h1>
        {error ? <p style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{error}. Prueba de nuevo en unos minutos.</p> : (
          <>
            <div style={{ height: 14, borderRadius: 7, background: "rgba(11,11,12,.15)" }}><div style={{ width: `${Math.max(4, w)}%`, height: "100%", borderRadius: 7, background: "#2F45E8", transition: "width .6s" }} /></div>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{p?.total ? `${done} de ${p.total} recorridos` : "Reuniendo tus entrenos"}</p>
          </>
        )}
      </div>
    </div>
  );
}
