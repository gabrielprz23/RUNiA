// Dibujo en canvas de la animación del año y de la imagen para compartir. Solo navegador.
import { APP_NAME } from "@/lib/brand";
import { WORDMARK } from "@/lib/wordmark";
import type { ReplayEvent, Story } from "./types";

const INK = "#0B0B0C", WHT = "#F5F5F3", YEL = "#D4F53C", BLU = "#2F45E8", DOTS = { run: WHT, box: "#FF8A3D", third: "#6374FF", other: "#9A9DA3" } as const;
const MES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const font = (w: number, s: number) => `${w} ${s}px "Inter Tight", system-ui, sans-serif`;
const num = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const angle = (a: number) => (a / 365) * Math.PI * 2 - Math.PI / 2;
type Ctx = CanvasRenderingContext2D;
const spacing = (c: Ctx, px: number) => { (c as Ctx & { letterSpacing?: string }).letterSpacing = `${px}px`; };

export const loadFonts = () => Promise.all([900, 800, 700, 600].map((w) => document.fonts.load(font(w, 30), "0123456789aé"))).catch(() => null);

interface Timed extends ReplayEvent { s: number; f: number; len: number }
export interface Timeline { ev: Timed[]; total: number; name: string; year: string }

/** Reparte el tiempo: las carreras se paran un momento y el resto va seguido (unos 20 s en total). */
export function timeline(story: Story): Timeline {
  const races = story.events.filter((e) => e.race).length, raceLen = Math.max(1.1, Math.min(1.9, 9 / Math.max(1, races)));
  const raw = (e: ReplayEvent) => (e.p ? 0.15 : 0.055), rest = story.events.filter((e) => !e.race).reduce((a, e) => a + raw(e), 0);
  const k = Math.min(1.6, Math.min(13, Math.max(9, rest)) / (rest || 1));
  let t = 0;
  const ev = story.events.map((e) => { const len = e.race ? raceLen : raw(e) * k, s = t; t += len; return { ...e, s, len, f: t }; });
  return { ev, total: t + 0.3, name: story.name.toUpperCase().slice(0, 12), year: story.year };
}

const CX = 195, CY = 332;
function trace(c: Ctx, p: [number, number][], k: number) {
  const n = Math.max(2, Math.ceil(p.length * Math.max(0, Math.min(1, k))));
  c.beginPath();
  for (let i = 0; i < n; i++) { const [x, y] = p[i]; if (i) c.lineTo(CX + x, CY + y); else c.moveTo(CX + x, CY + y); }
  c.stroke();
  return p[n - 1];
}

/** Un instante de la animación, en un lienzo de 390 × 844. */
export function drawReplay(c: Ctx, tl: Timeline, t: number) {
  const { ev, total } = tl, done = t >= total - 0.3;
  c.fillStyle = INK; c.fillRect(-60, -60, 510, 1000);
  c.lineJoin = c.lineCap = "round"; c.globalAlpha = 1; spacing(c, 0);
  let km = 0, h = 0, up = 0, n = 0, cur: Timed | null = null;
  for (const e of ev) {
    const k = Math.min(1, (t - e.s) / (e.race ? e.len * 0.5 : e.len));
    if (k <= 0) break;
    cur = e; n++; km += e.km * k; h += e.h * k; up += e.e * k;
  }
  c.textAlign = "center"; c.textBaseline = "middle";
  for (let m = 0; m < 12; m++) {
    const a = angle(m * 30.4 + 15), on = !done && cur?.m === m;
    c.font = font(on ? 800 : 700, 12); c.fillStyle = on ? YEL : "#9A9DA3"; c.fillText(MES[m][0], CX + Math.cos(a) * 171, CY + Math.sin(a) * 171);
  }
  for (const e of ev) {
    if (e.s > t) break;
    const a = angle(e.a); c.fillStyle = e.race ? YEL : DOTS[e.k];
    c.beginPath(); c.arc(CX + Math.cos(a) * 154, CY + Math.sin(a) * 154, e.race ? 4.5 : 2.6, 0, 7); c.fill();
  }
  const live = cur?.race && t < cur.f && !done ? cur : null;
  const many = ev.filter((e) => e.p).length, base = many > 120 ? 0.22 : 0.34;
  for (const e of ev) {
    if (e.s > t) break;
    if (!e.p || e.race) continue;
    const age = t - e.f, fresh = live ? 0 : Math.max(0, 1 - Math.max(0, age) / 0.5);
    c.globalAlpha = (live ? base / 2 : base) + (1 - base) * fresh; c.strokeStyle = WHT; c.lineWidth = age < 0 ? 2.6 : 1.5;
    trace(c, e.p, (t - e.s) / e.len);
  }
  for (const e of ev) {
    if (e.s > t) break;
    if (!e.p || !e.race) continue;
    const on = live === e;
    c.globalAlpha = on ? 1 : live ? 0.35 : 0.85; c.strokeStyle = YEL; c.lineWidth = on ? 4.5 : 2;
    const head = trace(c, e.p, (t - e.s) / (e.len * 0.5));
    if (on) { c.fillStyle = WHT; c.beginPath(); c.arc(CX + head[0], CY + head[1], 6, 0, 7); c.fill(); }
  }
  c.globalAlpha = 1; c.textBaseline = "alphabetic";
  c.textAlign = "left"; c.fillStyle = WHT; c.font = font(900, 34); spacing(c, -1.4); c.fillText(tl.year, 24, 92);
  c.textAlign = "right"; c.fillStyle = YEL; c.fillText(done ? tl.name : cur ? MES[cur.m] : MES[ev[0]?.m ?? 0], 366, 92);
  if (live) {
    c.globalAlpha = Math.min(1, (t - live.s) / 0.25); c.textAlign = "left"; c.fillStyle = YEL; spacing(c, -1);
    let size = 30; c.font = font(900, size); while (size > 18 && c.measureText(live.race!).width > 342) { size--; c.font = font(900, size); }
    c.fillText(live.race!, 24, 560); spacing(c, 0); c.fillStyle = WHT; c.font = font(700, 17); c.fillText(live.info ?? "", 24, 585); c.globalAlpha = 1;
  }
  c.textAlign = "left"; c.fillStyle = WHT; c.font = font(900, 104); spacing(c, -6); c.fillText(num(km), 18, 690);
  const w = c.measureText(num(km)).width; spacing(c, -0.5); c.font = font(800, 26); c.fillText("km", 24 + w, 690); spacing(c, 0);
  [[num(n), "entrenos"], [`${num(h)} h`, "en marcha"], [`${num(up)} m`, "de subida"]].forEach(([a, b], i) => {
    const x = 24 + i * 120;
    c.fillStyle = WHT; c.font = font(800, 24); c.fillText(a, x, 738); c.fillStyle = "#B9BCC2"; c.font = font(600, 14); c.fillText(b, x, 758);
  });
}

/** La imagen para compartir: 390 × 693 (9:16). Los recorridos salen del centro repartidos en círculo. */
export function drawCard(c: Ctx, story: Story) {
  c.globalAlpha = 1; c.fillStyle = BLU; c.fillRect(0, 0, 390, 694);
  c.textBaseline = "alphabetic"; c.textAlign = "left"; spacing(c, -0.2);
  c.fillStyle = "#FFFFFF"; c.font = font(700, 18); c.fillText(`${story.name} · ${story.year}`, 30, 74);
  c.save(); c.translate(360 - WORDMARK.width * 0.155, 74); c.scale(0.155, 0.155); c.fillStyle = YEL; c.fill(new Path2D(WORDMARK.arm)); c.fillStyle = "#FFFFFF"; c.fill(new Path2D(WORDMARK.letters)); c.restore();
  c.textAlign = "left"; c.fillStyle = YEL; c.font = font(900, 50); spacing(c, -2.2);
  story.card.title.split("\n").forEach((l, i) => c.fillText(l, 28, 122 + i * 46));
  const runs = story.events.filter((e) => e.p), cy = 338, k = 0.98, many = runs.length > 120;
  c.lineJoin = c.lineCap = "round";
  for (const pass of [false, true]) runs.forEach((e, i) => {
    if (!!e.race !== pass) return;
    const th = (i / runs.length) * Math.PI * 2 - Math.PI / 2 - angle(e.a), co = Math.cos(th) * k, si = Math.sin(th) * k;
    c.globalAlpha = pass ? 1 : many ? 0.45 : 0.7; c.strokeStyle = pass ? YEL : "#FFFFFF"; c.lineWidth = pass ? 3 : 1.7;
    c.beginPath(); e.p!.forEach(([x, y], j) => { const X = 195 + x * co - y * si, Y = cy + x * si + y * co; if (j) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke();
  });
  c.globalAlpha = 1;
  story.card.stats.forEach((s, i) => {
    const x = i % 2 ? 214 : 30, y = 548 + Math.floor(i / 2) * 78;
    c.fillStyle = "#FFFFFF"; c.font = font(900, 46); spacing(c, -2.2); c.fillText(s.v, x, y); spacing(c, 0); c.font = font(700, 16); c.fillText(s.l, x + 1, y + 21);
  });
}

export function cardCanvas(story: Story): HTMLCanvasElement {
  const el = document.createElement("canvas"); el.width = 1080; el.height = 1920;
  const c = el.getContext("2d")!, s = 1080 / 390; c.setTransform(s, 0, 0, s, 0, 0); drawCard(c, story);
  return el;
}

export const canMakeVideo = () => typeof window !== "undefined" && "VideoEncoder" in window;

/** El vídeo de la animación (1080 × 1920, 30 fps). Se hace en el propio móvil. */
export async function makeVideo(story: Story, onProgress: (p: number) => void, cancelled: () => boolean): Promise<File | null> {
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource } = await import("mediabunny");
  await loadFonts();
  const el = document.createElement("canvas"); el.width = 1080; el.height = 1920;
  const c = el.getContext("2d", { alpha: false })!, tl = timeline(story), S = 2.55, FPS = 30, N = Math.ceil((tl.total + 2.4) * FPS);
  const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const source = new CanvasSource(el, { codec: "avc", bitrate: 6_000_000 });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  for (let i = 0; i < N; i++) {
    if (cancelled()) { await output.cancel(); return null; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = INK; c.fillRect(0, 0, 1080, 1920);
    c.setTransform(S, 0, 0, S, (1080 - 390 * S) / 2, -60); drawReplay(c, tl, Math.min(tl.total, i / FPS));
    await source.add(i / FPS, 1 / FPS);
    if (i % 6 === 0) { onProgress(i / N); await new Promise((r) => setTimeout(r, 0)); }
  }
  await output.finalize();
  return new File([target.buffer!], `${APP_NAME} ${story.year}.mp4`, { type: "video/mp4" });
}
