"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Mark } from "@/components/Brand";
import type { Slide, SportClass } from "@/lib/wrapped/types";

const INK = "#0B0B0C", YEL = "#D4F53C", BLU = "#2F45E8", WHT = "#F5F5F3", ORA = "#FF8A3D";
/** Fondo y tinta de cada pantalla. */
export const LOOK: Record<Slide["t"], [string, string]> = {
  cover: [YEL, INK], km: [BLU, "#FFFFFF"], climb: [WHT, INK], months: [INK, WHT], route: [YEL, INK], day: [WHT, INK], hours: [BLU, "#FFFFFF"], sports: [ORA, INK],
  beats: [INK, WHT], pizzas: [WHT, INK], rematch: [BLU, "#FFFFFF"], races: [YEL, INK], bests: [WHT, INK], replay: [INK, WHT], title: [YEL, INK], share: [INK, WHT],
};

/** Tamaño para que un número grande quepa en `width`. */
const fit = (t: string, max: number, width = 344) => Math.min(max, width / [...t].reduce((a, ch) => a + (/\d/.test(ch) ? 0.59 : /[.,:]/.test(ch) ? 0.22 : ch === " " ? 0.18 : 0.62), 0));
const delay = (s: number) => ({ "--d": `${s.toFixed(3)}s` }) as CSSProperties;

/** Número que sube hasta su valor al entrar en la pantalla. */
function Count({ v }: { v: string }) {
  const m = /^(\D*)([\d.]+)(.*)$/.exec(v), end = m ? Number(m[2].replace(/\./g, "")) : 0, simple = !!m && !/[,:]/.test(v) && end >= 10;
  const [n, setN] = useState(simple ? 0 : end);
  useEffect(() => {
    if (!simple) return;
    let raf = 0; const t0 = performance.now() + 220;
    const step = (now: number) => { const k = Math.max(0, Math.min(1, (now - t0) / 1100)), e = 1 - (1 - k) ** 3; setN(Math.round(end * e)); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [end, simple]);
  if (!simple) return <>{v}</>;
  return <><span aria-hidden="true">{m![1]}{String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}{m![3]}</span><span className="sr-only">{v}</span></>;
}
const Head = ({ children }: { children: ReactNode }) => <div className="wr-head">{children}</div>;
const Foot = ({ children }: { children: ReactNode }) => <div className="wr-foot">{children}</div>;
const Title = ({ children, size, color, tight }: { children: ReactNode; size: number; color?: string; tight?: boolean }) => <h2 style={{ fontSize: size, color, ...(tight ? { letterSpacing: "-0.048em", lineHeight: 0.95 } : {}) }}>{children}</h2>;
const longest = (t: string) => Math.max(...t.split("\n").map((l) => l.length));
const titleSize = (t: string, max: number) => Math.min(max, Math.round(342 / (longest(t) * 0.5)));

export default function SlideView({ s }: { s: Slide }) {
  switch (s.t) {
    case "cover": return <Cover s={s} />;
    case "km": return <Km s={s} />;
    case "climb": return <Climb s={s} />;
    case "months": return <Months s={s} />;
    case "route": return <Route s={s} />;
    case "day": return <Day s={s} />;
    case "hours": return <Hours s={s} />;
    case "sports": return <Sports s={s} />;
    case "beats": return <Beats s={s} />;
    case "pizzas": return <Pizzas s={s} />;
    case "rematch": return <Rematch s={s} />;
    case "races": return <Races s={s} />;
    case "bests": return <Bests s={s} />;
    case "title": return <YearTitle s={s} />;
    default: return null;
  }
}
type P<T extends Slide["t"]> = { s: Extract<Slide, { t: T }> };

function Cover({ s }: P<"cover">) {
  return (
    <>
      <div className="wr-abs wr-num" aria-hidden="true" style={{ left: 18, top: 100, fontSize: 304, lineHeight: 0.8 }}><div className="wr-up">{s.year.slice(0, 2)}</div><div className="wr-up" style={delay(0.12)}>{s.year.slice(2)}</div></div>
      <svg className="wr-svg" style={{ top: 4 }} width="390" height="844" viewBox="0 0 390 844" aria-hidden="true"><path className="wr-draw" pathLength={1} d="M-70 330 C 40 150, 150 190, 170 280 S 90 420, 150 450 S 330 380, 330 480 S 180 560, 230 620 S 350 640, 470 560" fill="none" stroke={BLU} strokeWidth="16" strokeLinecap="round" /></svg>
      <Foot><Title size={titleSize(`año, ${s.name}`, 44)}>{`Este ha sido tu\naño, ${s.name}`}</Title><p style={{ fontSize: 17 }}>{s.line}</p></Foot>
    </>
  );
}

function Km({ s }: P<"km">) {
  const n = Math.max(1, Math.ceil(s.bars - 0.02)), cols = n > 40 ? 3 : n > 18 ? 2 : 1, rows = Math.ceil(n / cols), pitch = Math.min(30, 296 / rows), size = fit(s.km, 196);
  return (
    <>
      <div className="wr-abs wr-num wr-up" style={{ left: 16, top: 80, height: 170, fontSize: size, display: "flex", alignItems: "flex-end" }}><span><Count v={s.km} /></span></div>
      <div className="wr-abs wr-up" style={{ ...delay(0.08), left: 24, right: 24, top: 268 }}><Title size={32}>kilómetros corriendo</Title></div>
      <div className="wr-abs" style={{ left: 24, right: 24, top: 338, display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, columnGap: 12, gridAutoRows: pitch }}>
        {Array.from({ length: n }, (_, i) => <span key={i} className="wr-grow" style={{ width: `${Math.max(4, Math.min(1, s.bars - i) * 100)}%`, height: Math.min(14, pitch * 0.6), borderRadius: 8, background: YEL, ...delay(Math.min(1.4, i * 0.06)) }} />)}
      </div>
      <Foot><Title size={32}>{s.title}</Title><p style={{ fontSize: 17 }}>{s.line}</p></Foot>
    </>
  );
}

function Climb({ s }: P<"climb">) {
  // El sendero sube por la ladera izquierda; la marca va a la altura que toca
  const PTS: [number, number][] = [[30, 400], [110, 268], [128, 262], [232, 60]], y = 400 - 340 * Math.min(1, s.pct);
  const path: [number, number][] = [PTS[0]];
  for (let i = 1; i < PTS.length; i++) {
    const [a, b] = [PTS[i - 1], PTS[i]];
    if (b[1] > y) { path.push(b); continue; }
    const k = (a[1] - y) / (a[1] - b[1] || 1); path.push([a[0] + (b[0] - a[0]) * k, y]); break;
  }
  const [mx, my] = path[path.length - 1], over = s.pct >= 1, low = my > 250;
  return (
    <>
      <div className="wr-abs wr-up" style={{ left: 18, top: 78, display: "flex", flexDirection: "column", gap: 8 }}>
        <span className="wr-num" style={{ fontSize: fit(s.m, 132), color: BLU }}><Count v={s.m} /></span>
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em", paddingLeft: 6, lineHeight: 1.1 }}>metros cuesta arriba</span>
      </div>
      <svg className="wr-svg" style={{ top: 250 }} width="390" height="420" viewBox="0 0 390 420" role="img" aria-label={`${s.peak} con tu subida acumulada`}>
        <path d="M-80 420 L30 400 L110 268 L128 262 L232 60 L252 74 L268 66 L318 190 L334 204 L400 330 L470 420 Z" fill={INK} />
        <path d="M232 60 L252 74 L268 66 L286 112 L262 100 L246 122 L226 98 L204 116 Z" fill="#FFFFFF" />
        <path className="wr-draw" pathLength={1} d={`M${path.map((q) => q.map((v) => v.toFixed(0)).join(" ")).join(" L")}`} fill="none" stroke={YEL} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
        <circle className="wr-pop" style={delay(1.6)} cx={mx} cy={my} r="10" fill={BLU} stroke="#FFFFFF" strokeWidth="4" />
        {!over && <text className="wr-fade" style={delay(1.7)} x={low ? mx + 22 : mx - 18} y={low ? my + 6 : my - 10} fontSize="22" fontWeight="800" textAnchor={low ? "start" : "end"} fill={low ? "#FFFFFF" : INK}>Tú, al {Math.round(s.pct * 100)} %</text>}
        <text x="258" y="40" fontSize="17" fontWeight="800" textAnchor="middle" fill={INK}>{s.peak}, {s.peakM} m</text>
      </svg>
      <Foot><p>{s.line}</p></Foot>
    </>
  );
}

function Months({ s }: P<"months">) {
  const n = s.months.length, max = Math.max(...s.months.map((m) => m.km), 1), x = (i: number) => 28 + (i * 334) / (n - 1), y = (v: number) => 556 - (v / max) * 300;
  // Los mínimos llevan el número por debajo de la línea (si hay sitio sobre los meses)
  const v = (i: number) => s.months[i]?.km ?? Infinity, under = (i: number) => v(i) > max * 0.25 && v(i) <= v(i - 1) && v(i) <= v(i + 1);
  let d = `M${x(0)} ${y(s.months[0].km).toFixed(1)}`;
  for (let i = 1; i < n; i++) { const m = (x(i - 1) + x(i)) / 2; d += ` C ${m.toFixed(1)} ${y(s.months[i - 1].km).toFixed(1)}, ${m.toFixed(1)} ${y(s.months[i].km).toFixed(1)}, ${x(i).toFixed(1)} ${y(s.months[i].km).toFixed(1)}`; }
  return (
    <>
      <Head><Title size={titleSize(s.title, 46)}>{s.title}</Title></Head>
      <svg className="wr-svg" style={{ top: 0 }} width="390" height="844" viewBox="0 0 390 844" role="img" aria-label="Kilómetros por mes">
        <path className="wr-draw" pathLength={1} d={d} fill="none" stroke={YEL} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
        {s.months.map((m, i) => <text key={i} x={x(i)} y="594" fontSize="13" fontWeight="700" textAnchor="middle" fill={s.marks.includes(i) ? WHT : "#9A9DA3"}>{m.l}</text>)}
        {s.marks.map((i) => <text key={i} className="wr-fade" style={delay(0.2 + (i / n) * 1.6)} x={x(i)} y={y(s.months[i].km) + (under(i) ? 38 : -18)} fontSize="22" fontWeight="800" textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} dx={i === 0 ? -8 : i === n - 1 ? 8 : 0} fill={WHT}>{s.months[i].km}</text>)}
      </svg>
      <Foot><p>{s.line}</p></Foot>
    </>
  );
}

function Route({ s }: P<"route">) {
  const size = fit(String(s.n), 190, 230);
  return (
    <>
      <div className="wr-abs wr-up" style={{ left: 18, top: 78, display: "flex", alignItems: "flex-end", gap: 12 }}>
        <span className="wr-num" style={{ fontSize: size, lineHeight: 0.8 }}><Count v={String(s.n)} /></span>
        <span style={{ fontSize: 30, fontWeight: 800, lineHeight: 1, letterSpacing: "-0.03em", whiteSpace: "pre-line" }}>{"veces la\nmisma\nruta"}</span>
      </div>
      <svg className="wr-svg" style={{ top: 262 }} width="390" height="340" viewBox="-195 -170 390 340" role="img" aria-label={`${s.n} recorridos casi iguales, uno encima de otro`}>
        {s.paths.map((p, i) => <path key={i} className="wr-draw" pathLength={1} d={`M${p.map((q) => q.join(" ")).join(" L")}`} fill="none" stroke={BLU} strokeOpacity="0.72" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" style={delay(i * 0.1)} />)}
      </svg>
      <Foot><Title size={32}>Te la sabes de memoria</Title><p style={{ fontSize: 17 }}>{s.line}</p></Foot>
    </>
  );
}

function Day({ s }: P<"day">) {
  // Puntos de dos en dos; si son muchos, más pequeños y en más columnas
  const max = Math.max(...s.days), per = max > 40 ? 3 : 2, cell = Math.min(20, 345 / Math.ceil(max / per), 45 / per), dot = cell - 3;
  return (
    <>
      <Head><Title size={titleSize(s.title, 64)} color={BLU} tight>{s.title}</Title></Head>
      <div className="wr-abs" style={{ left: 24, right: 24, top: 236, height: 392, display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
        {s.days.map((n, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 12 }}>
            <div className="wr-rise" style={{ ...delay(i * 0.07), width: per * cell - 3 + 0.5, display: "flex", flexWrap: "wrap-reverse", gap: 3 }}>{Array.from({ length: n }, (_, k) => <span key={k} style={{ width: dot, height: dot, borderRadius: dot, background: i === s.top ? BLU : INK }} />)}</div>
            <span style={{ fontSize: 17, fontWeight: 800, color: i === s.top ? BLU : INK }}>{"LMXJVSD"[i]}</span>
          </div>
        ))}
      </div>
      <Foot><p>{s.line}</p></Foot>
    </>
  );
}

function Hours({ s }: P<"hours">) {
  const max = Math.max(...s.hours, 1), R = 84, at = (h: number, r: number): [number, number] => { const a = ((h * 15 - 90) * Math.PI) / 180; return [195 + Math.cos(a) * r, 190 + Math.sin(a) * r]; };
  const e = s.empty != null ? at(s.empty, R) : null;
  return (
    <>
      <Head><Title size={titleSize(s.title, 62)} tight>{s.title}</Title></Head>
      <svg className="wr-svg" style={{ top: 222 }} width="390" height="400" viewBox="0 0 390 400" role="img" aria-label="Entrenos por hora de inicio en un reloj de 24 horas">
        {s.hours.map((n, h) => {
          const [x, y] = at(h, R);
          if (!n) return h === s.empty ? null : <circle key={h} cx={x} cy={y} r="3" fill="#FFFFFF" fillOpacity="0.6" />;
          const [X, Y] = at(h, R + 8 + (n / max) * 92);
          return <path key={h} className="wr-draw" pathLength={1} style={{ ...delay(h * 0.03), animationDuration: "0.6s" }} d={`M${x.toFixed(1)} ${y.toFixed(1)} L${X.toFixed(1)} ${Y.toFixed(1)}`} stroke={h === s.top ? YEL : "#FFFFFF"} strokeWidth="15" strokeLinecap="round" />;
        })}
        {[0, 6, 12, 18].map((h) => { const [x, y] = at(h, 58); return <text key={h} x={x} y={y + 4} fontSize="12" fontWeight="700" textAnchor="middle" fill="#FFFFFF" fillOpacity="0.75">{h}</text>; })}
        {e && (
          <g className="wr-fade" style={delay(0.9)}>
            <circle cx={e[0]} cy={e[1]} r="8" fill={ORA} /><path d={`M${e[0] - 8} ${e[1] + 8} L${e[0] - 44} ${e[1] + 62}`} stroke={ORA} strokeWidth="3" />
            <text x={e[0] - 44} y={e[1] + 84} fontSize="17" fontWeight="800" textAnchor="middle" fill="#FFFFFF">{s.empty}:00, nada</text>
          </g>
        )}
        <text x="195" y="190" fontSize="32" fontWeight="900" textAnchor="middle" fill={YEL} letterSpacing="-1">{s.top} h</text>
        <text x="195" y="208" fontSize="12" fontWeight="700" textAnchor="middle" fill="#FFFFFF">hora punta</text>
      </svg>
      <Foot><p>{s.line}</p></Foot>
    </>
  );
}

const CELL: Record<SportClass, React.CSSProperties> = { run: { background: "#FFFFFF" }, box: { background: INK }, third: { background: BLU }, other: { boxShadow: `inset 0 0 0 2.5px ${INK}` } };
function Sports({ s }: P<"sports">) {
  const n = s.cells.length, cols = n <= 121 ? 11 : n <= 180 ? 13 : n <= 256 ? 16 : n <= 340 ? 19 : 22;
  return (
    <>
      <Head><Title size={titleSize(s.title, 62)} tight>{s.title}</Title></Head>
      <div className="wr-abs" style={{ left: 24, right: 24, top: 218, display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: cols > 13 ? 3.5 : 5 }}>
        {s.cells.map((k, i) => <span key={i} className="wr-pop" style={{ ...delay((i / n) * 1.1), aspectRatio: "1", borderRadius: cols > 13 ? 4 : 6, ...CELL[k] }} />)}
      </div>
      <Foot>
        <div style={{ display: "grid", gridTemplateColumns: "158px minmax(0, 1fr)", gap: "14px 12px", marginBottom: 4 }}>
          {s.legend.map((l) => (
            <div key={l.k} style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <span style={{ width: 18, height: 18, borderRadius: 5, flex: "none", ...CELL[l.k] }} />
              <span style={{ fontSize: 30, fontWeight: 900, letterSpacing: "-0.04em", lineHeight: 1 }}>{l.n}</span>
              <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.1 }}>{l.l}</span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 17 }}>Cada cuadro es un entreno, en orden.</p>
      </Foot>
    </>
  );
}

function Beats({ s }: P<"beats">) {
  let d = "M-70 80"; for (let i = 0; i < 6; i++) d += " h34 l7 -16 l8 16 h8 l7 14 l10 -74 l11 88 l7 -28 h12";
  const size = Math.min(fit(s.beats, 84), fit(s.steps, 84));
  const Num = ({ v, l, c, top }: { v: string; l: string; c: string; top: number }) => (
    <div className="wr-abs wr-up" style={{ left: 24, right: 24, top, display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: size, fontWeight: 900, lineHeight: 0.95, letterSpacing: "-0.06em", color: c }}><Count v={v} /></span>
      <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>{l}</span>
    </div>
  );
  return (
    <>
      <Num v={s.beats} l="latidos entrenando" c={WHT} top={76} />
      <svg className="wr-svg" style={{ top: 204 }} width="390" height="130" viewBox="0 0 390 130" aria-hidden="true"><path className="wr-draw" pathLength={1} d={d} fill="none" stroke={ORA} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" /></svg>
      <Num v={s.steps} l="pasos corriendo" c={YEL} top={392} />
      <svg className="wr-svg" style={{ top: 524 }} width="390" height="50" viewBox="0 0 390 50" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <ellipse key={i} cx={-40 + i * 31.5} cy={10 + (i % 2) * 26} rx="11" ry="6.5" fill={YEL} />)}</svg>
      <Foot><Title size={36}>{s.title}</Title><p style={{ fontSize: 17 }}>{s.line}</p></Foot>
    </>
  );
}

function Pizzas({ s }: P<"pizzas">) {
  const n = Math.min(s.n, 400), cols = n <= 56 ? 8 : n <= 90 ? 10 : n <= 150 ? 13 : n <= 220 ? 16 : n <= 300 ? 18 : 21, pitch = 342 / cols, k = (pitch - Math.max(2, pitch * 0.12)) / 38;
  return (
    <>
      <div className="wr-abs wr-up" style={{ left: 18, top: 78, display: "flex", alignItems: "flex-end", gap: 14 }}>
        <span className="wr-num" style={{ fontSize: fit(String(s.n), 180, 232), lineHeight: 0.8, color: BLU }}><Count v={String(s.n)} /></span>
        <span style={{ fontSize: 34, fontWeight: 800, lineHeight: 1, letterSpacing: "-0.03em" }}>pizzas</span>
      </div>
      <svg className="wr-svg" style={{ top: 264 }} width="390" height="390" viewBox="0 0 390 390" role="img" aria-label={`${s.n} pizzas`}>
        <defs><g id="wr-pz"><circle cx="19" cy="19" r="19" fill="#C8752B" /><circle cx="19" cy="19" r="15.5" fill="#FFC94D" /><path d="M19 3 V35 M5 11 L33 27 M33 11 L5 27" stroke="#E0A02F" strokeWidth="1.4" /><circle cx="13" cy="13" r="3.8" fill="#D92B2B" /><circle cx="25" cy="15" r="3.8" fill="#D92B2B" /><circle cx="18" cy="26" r="3.8" fill="#D92B2B" /></g></defs>
        {Array.from({ length: n }, (_, i) => <g key={i} transform={`translate(${(24 + (i % cols) * pitch).toFixed(1)} ${(Math.floor(i / cols) * pitch * 1.04).toFixed(1)}) scale(${k.toFixed(3)})`}><use className="wr-pop" style={delay((i / n) * 1.1)} href="#wr-pz" /></g>)}
      </svg>
      <Foot><p>{s.line}</p></Foot>
    </>
  );
}

function Rematch({ s }: P<"rematch">) {
  const X = 12 + 338 * Math.max(0.55, s.ratio * s.ratio * s.ratio * s.ratio * s.ratio * s.ratio); // la distancia se exagera para que se vea
  return (
    <>
      <Head><Title size={titleSize(s.title, 56)}>{s.title}</Title></Head>
      <div className="wr-abs" style={{ left: 24, right: 24, top: 216, display: "flex", justifyContent: "space-between" }}>
        {[s.a, s.b].map((r, i) => <div key={r.l} style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={{ fontSize: 17, fontWeight: 700 }}>{r.l}</span><span style={{ fontSize: 38, fontWeight: 800, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", color: i ? YEL : undefined }}>{r.t}</span></div>)}
      </div>
      <svg className="wr-svg" style={{ top: 332 }} width="390" height="180" viewBox="0 0 390 180" role="img" aria-label={`Al cruzar la meta la segunda vez, a la primera le faltaban ${s.left} metros`}>
        <path className="wr-draw" pathLength={1} d={`M-70 60 H${X.toFixed(0)}`} fill="none" stroke="#FFFFFF" strokeWidth="16" strokeLinecap="round" />
        <path className="wr-draw" pathLength={1} d="M-70 112 H350" fill="none" stroke={YEL} strokeWidth="16" strokeLinecap="round" />
        <path d="M358 24 V150" stroke="#FFFFFF" strokeWidth="4" strokeDasharray="9 7" />
        <path d={`M${(X + 16).toFixed(0)} 60 H346`} stroke="#FFFFFF" strokeWidth="2" strokeDasharray="3 5" />
        <text x={Math.min(330, (X + 358) / 2)} y="42" fill="#FFFFFF" fontSize="15" fontWeight="800" textAnchor="middle">{s.left} m</text>
      </svg>
      <div className="wr-abs wr-num wr-up" style={{ ...delay(1.3), left: 16, top: 524, fontSize: fit(s.diff, 130), letterSpacing: "-0.06em", color: YEL }}>{s.diff}</div>
      <Foot><p>{s.line}</p></Foot>
    </>
  );
}

function Races({ s }: P<"races">) {
  return (
    <>
      <Head><Title size={64} tight>{"Días de\ndorsal"}</Title></Head>
      <div className="wr-abs" style={{ left: 24, right: 24, top: 232, display: "flex", flexDirection: "column" }}>
        {s.rows.map((r, i) => (
          <div key={i} className="wr-up" style={{ ...delay(i * 0.09), borderTop: `2px solid ${INK}`, padding: "12px 0 14px", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10 }}>
            <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}><b style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.1 }}>{r.n}</b><span style={{ fontSize: 14, fontWeight: 600 }}>{r.i}</span></span>
            <span style={{ fontSize: 36, fontWeight: 900, letterSpacing: "-0.05em", lineHeight: 0.95, flex: "none" }}>{r.t}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Bests({ s }: P<"bests">) {
  const size = s.rows.length > 4 ? 48 : 56;
  return (
    <>
      <Head><span style={{ fontSize: 17, fontWeight: 700, color: BLU, lineHeight: 1.2 }}>{s.kicker}</span><Title size={60}>{s.title}</Title></Head>
      <div className="wr-abs" style={{ left: 24, right: 24, top: 316, display: "flex", flexDirection: "column" }}>
        {s.rows.map((r, i) => (
          <div key={r.l} className="wr-up" style={{ ...delay(i * 0.09), display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: s.rows.length > 4 ? "11px 0" : "14px 0", borderTop: `2px solid ${INK}` }}>
            <span style={{ fontSize: 22, fontWeight: 700 }}>{r.l}{r.d && <span style={{ fontSize: 14, fontWeight: 600, marginLeft: 8 }}>{r.d}</span>}</span>
            <span style={{ fontSize: size, fontWeight: 900, letterSpacing: "-0.05em", lineHeight: 0.95, fontVariantNumeric: "tabular-nums" }}>{r.t}</span>
          </div>
        ))}
      </div>
      <Foot><p style={{ fontSize: 17 }}>{s.line}</p></Foot>
    </>
  );
}

function YearTitle({ s }: P<"title">) {
  return (
    <>
      <svg className="wr-svg" style={{ top: 0 }} width="390" height="844" viewBox="0 0 390 844" aria-hidden="true"><path className="wr-draw" pathLength={1} d="M-80 330 C 50 330, 70 520, 150 520 S 250 500, 290 380 S 360 250, 480 236" fill="none" stroke={BLU} strokeWidth="22" strokeLinecap="round" /></svg>
      <Head><span style={{ fontSize: 17, fontWeight: 700 }}>Tu título de {s.year}</span><h2 style={{ fontSize: titleSize(s.title, 72), letterSpacing: "-0.05em", lineHeight: 0.9 }}>{s.title}</h2></Head>
      <Foot>
        <div style={{ background: INK, color: WHT, borderRadius: 24, padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}><span className="avatar" style={{ width: 30, height: 30, background: "#4A5DFF" }}><Mark size={25} /></span><span style={{ fontSize: 15, fontWeight: 700 }}>Tu entrenador</span></div>
          <p style={{ fontSize: s.coach.length > 230 ? 16 : 18 }}>{s.coach}</p>
        </div>
      </Foot>
    </>
  );
}
