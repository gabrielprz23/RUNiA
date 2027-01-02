"use client";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Los mensajes que llegan con el chat abierto se escriben poco a poco; los que ya estaban, no. */
const FirstSeen = createContext<number>(Infinity);
export function ChatFeed({ last, children }: { last: number; children: React.ReactNode }) {
  const [first] = useState(last);
  return <FirstSeen.Provider value={first}>{children}</FirstSeen.Provider>;
}

/** Negritas (**así**) en los mensajes del entrenador. */
function rich(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) => /^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part);
}
/** Los primeros n caracteres, sin dejar una negrita a medias. */
function upTo(text: string, n: number) {
  const cut = text.slice(0, n), open = (cut.match(/\*\*/g) ?? []).length % 2 === 1;
  return (open ? `${cut.replace(/\*$/, "")}**` : cut).replace(/\*{4}$/, "");
}

export const Typing = () => <span className="typing" role="status" aria-label="Tu entrenador está escribiendo"><i /><i /><i /></span>;

const bottom = () => document.documentElement.scrollHeight - window.innerHeight;
/** Acompaña al final del chat con suavidad, hasta llegar del todo. Si toca la pantalla para leer algo de arriba, lo deja en paz. */
const follower = {
  holds: 0, raf: 0, y: 0, free: false,
  hold() {
    this.holds++; this.free = false;
    if (this.raf) return;
    this.y = window.scrollY;
    const step = () => {
      const d = bottom() - this.y;
      if (this.free || (!this.holds && Math.abs(d) <= 0.5)) { this.raf = 0; return; }
      if (Math.abs(d) > 0.5) { this.y += d * 0.16; window.scrollTo(0, this.y); }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  },
  release() { this.holds--; },
  /** Al tocar la pantalla o al salir del chat. */
  stop() { this.free = true; cancelAnimationFrame(this.raf); this.raf = 0; },
};
function useFollow(on: boolean) {
  useEffect(() => { if (!on) return; follower.hold(); return () => follower.release(); }, [on]);
}

/** Mensaje del entrenador. Lo de debajo (copiar, botones) sale cuando termina de escribirse. */
export function CoachMessage({ id, text, foot, top, children }: { id: number; text: string; foot: React.ReactNode; top?: React.ReactNode; children?: React.ReactNode }) {
  const fresh = id > useContext(FirstSeen);
  const [n, setN] = useState(fresh ? 0 : text.length);
  const done = n >= text.length;
  const [follow, setFollow] = useState(fresh);
  useEffect(() => {
    if (!fresh) return;
    const t0 = performance.now(), ms = Math.min(6500, Math.max(900, text.length * 13)); // los largos, más deprisa: nunca más de 6,5 s
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      if (k >= 1) { setN(text.length); return; }
      const at = text.indexOf(" ", Math.floor(k * text.length)); // por palabras enteras
      setN(at < 0 ? text.length - 1 : at);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fresh, text]);
  useEffect(() => { if (!done || !fresh) return; const t = setTimeout(() => setFollow(false), 900); return () => clearTimeout(t); }, [done, fresh]);
  useFollow(follow);
  return (
    <>
      <div className="bubble coach-b">
        {top}
        {done ? rich(text) : (
          <>
            <span className="sr-only">{text}</span>
            {/* El texto completo, invisible y sin alto: la burbuja tiene su ancho final desde el principio */}
            <span aria-hidden="true" style={{ display: "block", height: 0, overflow: "hidden", visibility: "hidden" }}>{rich(text)}</span>
            <span aria-hidden="true">{rich(upTo(text, n))}</span>
          </>
        )}
        <div className="bubble-foot" style={{ visibility: done ? "visible" : "hidden" }}>{foot}</div>
      </div>
      {done && <div className={`stack-md${fresh ? " chat-in" : ""}`} style={{ gap: 12 }}>{children}</div>}
    </>
  );
}

/** Lo que pasa al final del chat: tu mensaje recién enviado, «escribiendo» y los errores. La respuesta llega aunque salgas. */
export default function ChatLive({ task, lastUser }: { task: { estado: "escribiendo" | "error"; error?: string } | null; lastUser: number }) {
  const router = useRouter();
  const [mine, setMine] = useState<{ text: string; id: number | null } | null>(null);
  useEffect(() => {
    const onSend = (e: Event) => setMine({ text: (e as CustomEvent<string>).detail, id: null });
    const onSent = (e: Event) => { const id = (e as CustomEvent<number | null>).detail; setMine((m) => (m && id ? { ...m, id } : null)); };
    window.addEventListener("runia:sending", onSend);
    window.addEventListener("runia:sent", onSent);
    return () => { window.removeEventListener("runia:sending", onSend); window.removeEventListener("runia:sent", onSent); };
  }, []);
  // En cuanto el mensaje guardado está en la lista, el provisional sobra: el cambio es en el mismo repintado y no se nota
  const showMine = !!mine && !(mine.id && lastUser >= mine.id);
  const writing = task?.estado === "escribiendo";
  const typing = writing || showMine;

  useEffect(() => {
    if (!writing) return;
    let alive = true, busy = false;
    const ask = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const r = await fetch("/api/coach/chat", { cache: "no-store" });
        if (r.ok && alive && (await r.json()).estado !== "escribiendo") {
          fetch("/api/coach/unread", { method: "POST" }).catch(() => null);
          router.refresh();
        }
      } catch { /* sin cobertura: se vuelve a preguntar */ } finally { busy = false; }
    };
    const t = setInterval(ask, 1500);
    document.addEventListener("visibilitychange", ask);
    return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", ask); };
  }, [writing, router]);

  // Al entrar, al final del todo; mientras escribe, acompañando
  useLayoutEffect(() => {
    let touched = false;
    const stop = () => { touched = true; follower.stop(); };
    const end = () => { if (!touched && !follower.raf) window.scrollTo(0, document.documentElement.scrollHeight); };
    const t = setTimeout(end, 0), ro = new ResizeObserver(end); // las letras y las fotos pueden mover el final al cargar
    ro.observe(document.body);
    const off = setTimeout(() => ro.disconnect(), 1500);
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    return () => { clearTimeout(t); clearTimeout(off); ro.disconnect(); follower.stop(); window.removeEventListener("touchmove", stop); window.removeEventListener("wheel", stop); };
  }, []);
  useFollow(typing);

  const [busy, setBusy] = useState(false);
  const retry = async () => { setBusy(true); await fetch("/api/coach/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reintentar: true }) }).catch(() => null); router.refresh(); setBusy(false); };
  return (
    <>
      {showMine && <div className="bubble user-b">{mine.text}</div>}
      {typing && <div className="bubble coach-b"><Typing /></div>}
      {task?.estado === "error" && !showMine && (
        <div className="stack" role="alert" style={{ gap: 8, alignSelf: "flex-start", maxWidth: "85%" }}>
          <span className="small error">{task.error}</span>
          <button type="button" className="btn small secondary" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={retry}>Reintentar</button>
        </div>
      )}
    </>
  );
}
