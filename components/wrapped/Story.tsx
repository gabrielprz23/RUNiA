"use client";
import { APP_NAME } from "@/lib/brand";
import "./wrapped.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Story } from "@/lib/wrapped/types";
import { canMakeVideo, cardCanvas, drawCard, drawReplay, loadFonts, makeVideo, timeline } from "@/lib/wrapped/draw";
import { IconX } from "@/components/icons";
import SlideView, { LOOK } from "./Slides";

const SLIDE_MS = 520;

export default function StoryPlayer({ story, back }: { story: Story; back: string }) {
  const router = useRouter();
  // cur = pantalla actual; prev = la que se está yendo mientras dura el paso
  const [{ cur, prev, dir }, setPos] = useState<{ cur: number; prev: number | null; dir: 1 | -1 }>({ cur: 0, prev: null, dir: 1 });
  const [scale, setScale] = useState(0);
  const root = useRef<HTMLDivElement>(null), fit = useRef<HTMLDivElement>(null), touch = useRef<{ x: number; y: number } | null>(null), swiped = useRef(0);
  const n = story.slides.length, [bg, ink] = LOOK[story.slides[cur].t];
  const go = useCallback((d: 1 | -1) => setPos((p) => { const next = p.cur + d; return next < 0 || next >= n ? p : { cur: next, prev: p.cur, dir: d }; }), [n]);
  const close = useCallback(() => router.push(back), [router, back]);

  useEffect(() => {
    if (prev == null) return;
    const t = setTimeout(() => setPos((p) => (p.cur === cur ? { ...p, prev: null } : p)), SLIDE_MS + 60);
    return () => clearTimeout(t);
  }, [cur, prev]);

  useEffect(() => {
    const el = fit.current!;
    const measure = () => setScale(Math.min(el.clientWidth / 390, el.clientHeight / 844, 1.3));
    const ro = new ResizeObserver(measure); ro.observe(el); measure();
    const key = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    const old = document.body.style.overflow; document.body.style.overflow = "hidden";
    void loadFonts();
    return () => { ro.disconnect(); window.removeEventListener("keydown", key); document.body.style.overflow = old; };
  }, [go, close]);

  // iOS tiñe la franja de la hora con el fondo de la página: que sea el de la pantalla actual
  useEffect(() => {
    const els = [document.documentElement, document.body], old = els.map((e) => e.style.background);
    els.forEach((e) => { e.style.background = bg; });
    return () => els.forEach((e, k) => { e.style.background = old[k]; });
  }, [bg]);

  const stage = { transform: `scale(${scale || 1}) translateX(-50%)`, visibility: scale ? "visible" : "hidden" } as const;
  const panel = (k: number, cls: string) => {
    const s = story.slides[k], [b, c] = LOOK[s.t];
    return (
      <div key={k} className={`wr-panel ${cls} ${dir < 0 ? "back" : ""}`} style={{ background: b, color: c }} aria-hidden={k !== cur}>
        <div className="wr-fit"><div className="wr-stage" style={stage}>
          {/* En el iPhone, una animación que empieza con la pantalla aún oculta se queda en su primer fotograma (todo invisible) */}
          {!scale ? null : s.t === "replay" ? <Replay story={story} /> : s.t === "share" ? <Share story={story} /> : <SlideView s={s} />}
        </div></div>
      </div>
    );
  };
  // Debajo de los botones de la pantalla no se pasa de página
  const free = ({ replay: 74, share: 214 } as Record<string, number>)[story.slides[cur].t] ?? 0;
  const tap = (d: 1 | -1) => { if (Date.now() - swiped.current > 400) go(d); };

  return (
    <div className="wr" ref={root} style={{ background: bg }} role="region" aria-label={`Tu año ${story.year}`}
      onTouchStart={(e) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
      onTouchEnd={(e) => {
        const t = touch.current, q = e.changedTouches[0]; touch.current = null;
        if (!t || !q) return;
        const dx = q.clientX - t.x;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(q.clientY - t.y) * 1.4) { swiped.current = Date.now(); go(dx < 0 ? 1 : -1); }
      }}>
      {prev != null && panel(prev, "wr-out")}
      {panel(cur, prev != null ? "wr-in" : "")}
      <div className="wr-over" style={{ color: ink }}>
        <div className="wr-fit" ref={fit}><div className="wr-stage" style={stage}>
          {cur > 0 && <button type="button" className="wr-tap" style={{ left: -40, width: 160, bottom: free }} onClick={() => tap(-1)} aria-label="Anterior" />}
          {cur < n - 1 && <button type="button" className="wr-tap" style={{ right: -40, width: cur ? 310 : 470, bottom: free }} onClick={() => tap(1)} aria-label="Siguiente" />}
          <div className="wr-bars" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-hidden="true">{story.slides.map((_, k) => <i key={k} style={{ opacity: k <= cur ? 1 : 0.25, transition: "opacity .35s" }} />)}</div>
          <button type="button" className="wr-x" onClick={close} aria-label="Cerrar"><IconX size={22} /></button>
        </div></div>
      </div>
    </div>
  );
}

function Replay({ story }: { story: Story }) {
  const ref = useRef<HTMLCanvasElement>(null), tl = useMemo(() => timeline(story), [story]);
  const [run, setRun] = useState(0), [done, setDone] = useState(false);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!; let raf = 0, dead = false;
    const paint = (t: number) => { c.setTransform(3, 0, 0, 3, 0, 0); drawReplay(c, tl, t); };
    setDone(false);
    void loadFonts().then(() => {
      if (dead) return;
      // Arranca sola al entrar, cuando termina el paso de pantalla
      paint(0);
      const t0 = performance.now() + (run ? 0 : 450);
      const step = (now: number) => { const t = (now - t0) / 1000; paint(Math.max(0, Math.min(tl.total, t))); if (t < tl.total) raf = requestAnimationFrame(step); else setDone(true); };
      raf = requestAnimationFrame(step);
    });
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, [tl, run]);
  return (
    <>
      <canvas ref={ref} width={1170} height={2532} style={{ position: "absolute", inset: 0, width: 390, height: 844 }} role="img" aria-label="Tu año dibujándose, recorrido a recorrido" />
      {done && <button type="button" className="wr-btn wr-up" onClick={() => setRun((x) => x + 1)} style={{ position: "absolute", zIndex: 6, left: 24, bottom: 20, height: 44, padding: "0 20px", fontSize: 15, background: "#2A2B2E", color: "#F5F5F3" }}>Ver otra vez</button>}
    </>
  );
}

async function shareFile(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const url = URL.createObjectURL(file), a = document.createElement("a");
  a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Share({ story }: { story: Story }) {
  const ref = useRef<HTMLCanvasElement>(null), dead = useRef(false);
  const [image, setImage] = useState<File | null>(null), [video, setVideo] = useState<File | null>(null);
  const [pct, setPct] = useState<number | null>(null), [msg, setMsg] = useState(""), [can, setCan] = useState(false);
  useEffect(() => {
    dead.current = false; setCan(canMakeVideo());
    void loadFonts().then(() => {
      if (dead.current || !ref.current) return;
      const c = ref.current.getContext("2d")!; c.setTransform(870 / 390, 0, 0, 870 / 390, 0, 0); drawCard(c, story);
      cardCanvas(story).toBlob((b) => { if (b && !dead.current) setImage(new File([b], `${APP_NAME} ${story.year}.png`, { type: "image/png" })); }, "image/png");
    });
    return () => { dead.current = true; };
  }, [story]);
  // iOS solo deja compartir justo después de tocar: primero se crea el vídeo y, cuando está, se comparte
  const onVideo = async () => {
    if (video) return shareFile(video);
    setPct(0); setMsg("");
    try {
      const f = await makeVideo(story, (p) => !dead.current && setPct(Math.round(p * 100)), () => dead.current);
      if (f && !dead.current) setVideo(f);
    } catch (e) { console.error("[vídeo]", e); if (!dead.current) { setCan(false); setMsg("Este móvil no ha podido crear el vídeo. La imagen sí está lista."); } }
    if (!dead.current) setPct(null);
  };
  return (
    <>
      <canvas ref={ref} width={870} height={1547} className="wr-up" role="img" aria-label="Resumen de tu año" style={{ position: "absolute", left: 45, top: 72, width: 300, height: 533, borderRadius: 26 }} />
      <div className="wr-abs" style={{ left: 24, right: 24, top: 640, display: "flex", gap: 10 }}>
        {can && <button type="button" className="wr-btn" disabled={pct != null} onClick={onVideo} style={{ background: "#D4F53C", color: "#0B0B0C" }}>{pct != null ? `Creando… ${pct} %` : video ? "Compartir vídeo" : "Crear vídeo"}</button>}
        <button type="button" className="wr-btn" disabled={!image} onClick={() => image && shareFile(image)} style={can ? { background: "#2A2B2E", color: "#F5F5F3" } : { background: "#D4F53C", color: "#0B0B0C" }}>Compartir imagen</button>
      </div>
      <div className="wr-abs" style={{ left: 24, right: 24, top: 710, textAlign: "center", fontSize: 15, fontWeight: 600, color: "#B9BCC2" }} role="status">{msg || (pct != null ? "No cierres esta pantalla." : "Listos para una historia de Instagram")}</div>
    </>
  );
}
