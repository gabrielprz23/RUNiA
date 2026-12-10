import { Decoder, Stream } from "@garmin/fitsdk";
import { unzipSync } from "fflate";
import type { Split } from "./types";

/** Una vuelta de Garmin. En un entreno estructurado, cada paso (calentamiento, serie, recuperación…) es una vuelta. */
export interface Lap {
  n: number;
  name: string;                         // "Calentamiento", "Carrera 2/3", "Recuperación 1/3"…
  kind: "warmup" | "active" | "rest" | "cooldown" | "other";
  step?: number | null;                 // índice del paso del entreno (las vueltas de un mismo paso comparten índice)
  distance_m: number;
  duration_s: number;                   // tiempo en marcha (como Garmin)
  avg_hr: number | null;
  max_hr: number | null;
  speed: number | null;                 // m/s
}

export interface Streams {
  v: 6;
  laps?: { source: "workout" | "manual"; items: Lap[] } | null;
  track: [number, number][];            // [lat, lon] reducido para el mapa
  series: {
    t: number[];                        // segundos desde el inicio (con pausas)
    tm?: number[];                      // tiempo en marcha (sin pausas), como Garmin
    brk?: boolean[];                    // true = hubo una pausa justo antes de este punto
    d: (number | null)[];               // km
    hr: (number | null)[];
    pace: (number | null)[];            // s/km (null parado)
    alt: (number | null)[];
    cad: (number | null)[];
  };
  zones: { floors: number[]; seconds: number[] } | null;
}

type Rec = {
  timestamp?: Date;
  positionLat?: number;
  positionLong?: number;
  heartRate?: number;
  enhancedSpeed?: number;
  speed?: number;
  enhancedAltitude?: number;
  altitude?: number;
  cadence?: number;
  distance?: number;
};

const SEMI = 180 / 2 ** 31;

/** Saca el .fit del zip que devuelve Garmin (o usa los bytes tal cual si ya es un .fit). */
export function fitBytesFromDownload(buf: Uint8Array): Uint8Array {
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    const files = unzipSync(buf);
    const name = Object.keys(files).find((n) => n.toLowerCase().endsWith(".fit"));
    if (!name) throw new Error("El zip de Garmin no trae un .fit");
    return files[name];
  }
  return buf;
}

function evenly<T>(arr: T[], max: number): T[] {
  if (arr.length <= max) return arr;
  const step = arr.length / max;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(arr[Math.floor(i * step)]);
  out.push(arr[arr.length - 1]);
  return out;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** zoneFloors: límites inferiores de Z1..Z5 en ppm. */
type LapMesg = { totalTimerTime?: number; totalElapsedTime?: number; totalDistance?: number; avgHeartRate?: number; maxHeartRate?: number; enhancedAvgSpeed?: number; avgSpeed?: number; intensity?: string | number; wktStepIndex?: number; lapTrigger?: string };
type StepMesg = { messageIndex?: number; wktStepName?: string; intensity?: string | number };

const KIND_NAME: Record<Lap["kind"], string> = { warmup: "Calentamiento", active: "Carrera", rest: "Recuperación", cooldown: "Enfriamiento", other: "Vuelta" };
const kindOf = (v: unknown): Lap["kind"] => {
  const s = String(v ?? "").toLowerCase();
  if (s === "warmup" || s === "2") return "warmup";
  if (s === "cooldown" || s === "3") return "cooldown";
  if (s === "rest" || s === "recovery" || s === "1" || s === "4") return "rest";
  if (s === "active" || s === "interval" || s === "0" || s === "5") return "active";
  return "other";
};

/**
 * Vueltas del reloj. Solo se usan si son de un entreno (pasos) o vueltas manuales:
 * las automáticas de cada km ya son los parciales por km.
 */
export function readLaps(messages: { lapMesgs?: LapMesg[]; workoutStepMesgs?: StepMesg[] }): Streams["laps"] {
  const raw = (messages.lapMesgs || []).filter((l) => (l.totalTimerTime ?? 0) > 0);
  if (raw.length < 2) return null;
  const fromWorkout = raw.some((l) => typeof l.wktStepIndex === "number");
  const manual = raw.some((l) => l.lapTrigger === "manual");
  if (!fromWorkout && !manual) return null;
  const steps = new Map<number, StepMesg>();
  (messages.workoutStepMesgs || []).forEach((st, i) => steps.set(st.messageIndex ?? i, st));

  const base = raw.map((l, i) => {
    const step = typeof l.wktStepIndex === "number" ? steps.get(l.wktStepIndex) : undefined;
    const kind = kindOf(l.intensity ?? step?.intensity);
    const label = (step?.wktStepName || "").trim() || (fromWorkout ? KIND_NAME[kind] : `Vuelta ${i + 1}`);
    const sp = l.enhancedAvgSpeed ?? l.avgSpeed ?? (l.totalDistance && l.totalTimerTime ? l.totalDistance / l.totalTimerTime : null);
    return {
      n: i + 1, label, step: l.wktStepIndex, kind,
      distance_m: Math.round(l.totalDistance ?? 0),
      duration_s: Math.round(l.totalTimerTime ?? 0),
      avg_hr: l.avgHeartRate ?? null, max_hr: l.maxHeartRate ?? null,
      speed: sp && sp > 0 ? sp : null,
    };
  });
  // Numera las repeticiones: "Carrera 1/3", "Carrera 2/3"…
  const total = new Map<string, number>();
  const key = (b: (typeof base)[number]) => `${b.step ?? "x"}|${b.label}`;
  for (const b of base) total.set(key(b), (total.get(key(b)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const items: Lap[] = base.map((b) => {
    const k = key(b);
    const c = (seen.get(k) ?? 0) + 1;
    seen.set(k, c);
    const tot = total.get(k)!;
    return { n: b.n, name: fromWorkout && tot > 1 ? `${b.label} ${c}/${tot}` : b.label, kind: b.kind, step: typeof b.step === "number" ? b.step : null, distance_m: b.distance_m, duration_s: b.duration_s, avg_hr: b.avg_hr, max_hr: b.max_hr, speed: b.speed };
  });
  return { source: fromWorkout ? "workout" : "manual", items };
}

export function parseFit(bytes: Uint8Array, zoneFloors: number[] | null): { streams: Streams; splits: Split[]; segments: Split[] } {
  const decoder = new Decoder(Stream.fromByteArray(Array.from(bytes)));
  const { messages } = decoder.read();
  const recs: Rec[] = (messages.recordMesgs || []).filter((r: Rec) => r.timestamp);
  if (!recs.length) throw new Error("El archivo no tiene registros");

  const t0 = recs[0].timestamp!.getTime();
  const rows = recs.map((r) => {
    const speed = r.enhancedSpeed ?? r.speed ?? null;
    return {
      t: Math.round((r.timestamp!.getTime() - t0) / 1000),
      lat: r.positionLat != null ? r.positionLat * SEMI : null,
      lon: r.positionLong != null ? r.positionLong * SEMI : null,
      hr: r.heartRate ?? null,
      speed,
      alt: r.enhancedAltitude ?? r.altitude ?? null,
      cad: r.cadence != null && r.cadence * 2 >= 100 ? r.cadence * 2 : null, // FIT guarda pasos/min por pierna; parado = sin dato
      dist: r.distance ?? null,
    };
  });

  // Mapa
  const pts = rows.filter((r) => r.lat != null && r.lon != null && Math.abs(r.lat!) > 0.0001).map((r) => [r.lat!, r.lon!] as [number, number]);
  const track = evenly(pts, 500).map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5] as [number, number]);

  // Series para gráficas, como Garmin: eje de "tiempo en marcha" (sin pausas) y cortes en cada pausa
  const tm: number[] = [];
  const gap: boolean[] = [];
  rows.forEach((r, i) => {
    const dt = i ? r.t - rows[i - 1].t : 0;
    gap.push(i > 0 && dt > 10);
    tm.push(i ? tm[i - 1] + (dt > 0 && dt <= 10 ? dt : 0) : 0);
  });
  // Ritmo suavizado con una ventana de ±6 s dentro del mismo tramo (sin cruzar pausas)
  const smooth: (number | null)[] = rows.map((_, i) => {
    let sum = 0, n = 0;
    for (let j = i; j >= 0 && tm[i] - tm[j] <= 6; j--) { const sp = rows[j].speed; if (sp != null && sp > 0.8) { sum += sp; n++; } if (gap[j]) break; }
    for (let j = i + 1; j < rows.length && tm[j] - tm[i] <= 6 && !gap[j]; j++) { const sp = rows[j].speed; if (sp != null && sp > 0.8) { sum += sp; n++; } }
    return n ? sum / n : null;
  });
  const MAX = 600;
  const step = Math.max(1, rows.length / MAX);
  const idx: number[] = [];
  for (let k = 0; k < rows.length; k += step) idx.push(Math.floor(k));
  if (idx[idx.length - 1] !== rows.length - 1) idx.push(rows.length - 1);
  const series: Streams["series"] = { t: [], tm: [], d: [], hr: [], pace: [], alt: [], cad: [], brk: [] };
  idx.forEach((i, k) => {
    const prev = k ? idx[k - 1] : i;
    let brk = false;
    for (let j = prev + 1; j <= i; j++) if (gap[j]) { brk = true; break; }
    const r = rows[i];
    series.t.push(r.t);
    series.tm!.push(tm[i]);
    series.brk!.push(brk);
    series.d.push(r.dist != null ? Math.round(r.dist) / 1000 : null);
    series.hr.push(r.hr);
    series.pace.push(smooth[i] ? Math.round(1000 / smooth[i]!) : null);
    series.alt.push(r.alt != null ? r1(r.alt) : null);
    series.cad.push(r.cad);
  });

  // Tiempo en zonas (con los registros completos)
  let zones: Streams["zones"] = null;
  if (zoneFloors && zoneFloors.length === 5 && rows.some((r) => r.hr != null)) {
    const seconds = [0, 0, 0, 0, 0];
    for (let i = 1; i < rows.length; i++) {
      const dt = rows[i].t - rows[i - 1].t;
      const hr = rows[i].hr;
      if (hr == null || dt <= 0 || dt > 10) continue; // ignora pausas
      let z = -1;
      for (let k = 4; k >= 0; k--) if (hr >= zoneFloors[k]) { z = k; break; }
      if (z >= 0) seconds[z] += dt;
    }
    zones = { floors: zoneFloors, seconds };
  }

  // Parciales por kilómetro (sin contar pausas)
  const splits: Split[] = [];
  let kmStart = 0, tMoving = 0, splitT = 0, hrSum = 0, hrN = 0, nextKm = 1000;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    const dt = b.t - a.t;
    if (dt > 0 && dt <= 10) tMoving += dt;
    if (b.hr != null) { hrSum += b.hr; hrN++; }
    if (b.dist != null && b.dist >= nextKm) {
      splits.push({ n: splits.length + 1, distance_m: b.dist - kmStart, duration_s: tMoving - splitT, avg_hr: hrN ? Math.round(hrSum / hrN) : null });
      kmStart = b.dist; splitT = tMoving; hrSum = 0; hrN = 0; nextKm += 1000;
    }
  }
  const last = rows[rows.length - 1];
  if (last.dist != null && last.dist - kmStart >= 100 && tMoving - splitT > 0) {
    splits.push({ n: splits.length + 1, distance_m: last.dist - kmStart, duration_s: tMoving - splitT, avg_hr: hrN ? Math.round(hrSum / hrN) : null });
  }

  // Tramos de carrera separados por pausas (en el hybrid, cada tramo es una ronda/estación)
  const segments: Split[] = [];
  let segStart = 0;
  const closeSeg = (from: number, to: number) => {
    const part = rows.slice(from, to + 1);
    const d0 = part.find((r) => r.dist != null)?.dist;
    const d1 = [...part].reverse().find((r) => r.dist != null)?.dist;
    if (d0 == null || d1 == null || d1 - d0 < 100) return;
    let t = 0;
    for (let i = 1; i < part.length; i++) { const dt = part[i].t - part[i - 1].t; if (dt > 0 && dt <= 10) t += dt; }
    const hrs = part.map((r) => r.hr).filter((h): h is number => h != null);
    if (t > 0) segments.push({ n: segments.length + 1, distance_m: d1 - d0, duration_s: t, avg_hr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null, max_hr: hrs.length ? Math.max(...hrs) : null, kind: "tramo" });
  };
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].t - rows[i - 1].t > 10) { closeSeg(segStart, i - 1); segStart = i; }
  }
  closeSeg(segStart, rows.length - 1);

  return { streams: { v: 6, track, series, zones, laps: readLaps(messages) }, splits, segments };
}
