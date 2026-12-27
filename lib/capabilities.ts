import "server-only";
import { db } from "./db";
import { garminGet } from "./garmin";
import { icuVo2, usingIntervals } from "./intervals-source";
import { addDays, localDate, weekStart } from "./dates";
import { getAthlete } from "./kvdata";
import { sportLabel } from "./sports";

// Lo que dicen los datos de Garmin de un atleta: volumen, ritmos, mejores marcas, VO2máx...
// Sirve para la bienvenida (que el entrenador le conozca desde el primer día).

type Row = {
  sport: string; local_date: string; distance_m: number | null; duration_s: number | null;
  avg_hr: number | null; avg_speed: number | null; raw: { list?: Record<string, unknown> } | null;
};

export interface Best { distancia: string; metros: number; segundos: number; fecha: string }
export interface Capabilities {
  desde: string | null;
  actividades: number;
  carreras: number;
  km_semana_media: number | null;   // últimas 8 semanas
  km_semana_max: number | null;
  carreras_semana: number | null;
  tirada_larga: { km: number; ritmo: string; fecha: string } | null; // últimas 12 semanas
  rodaje: { ritmo: string; fc: number | null; n: number } | null;      // rodajes suaves típicos
  mejores: Best[];
  vo2max: number | null;
  fc_max: number | null;
  tipos: { tipo: string; n: number }[];   // efecto de entrenamiento según Garmin
  otros: { deporte: string; por_semana: number }[];
}

const DIST_NAMES: Record<number, string> = { 1000: "1 km", 1609: "1 milla", 5000: "5K", 10000: "10K", 21098: "Media maratón", 21097: "Media maratón", 42195: "Maratón" };
const LABELS: Record<string, string> = {
  RECOVERY: "Recuperación", AEROBIC_BASE: "Base aeróbica", TEMPO: "Tempo", LACTATE_THRESHOLD: "Umbral",
  VO2MAX: "VO2máx", ANAEROBIC_CAPACITY: "Anaeróbico", SPEED: "Velocidad",
};

export const pace = (sPerKm: number) => `${Math.floor(sPerKm / 60)}:${String(Math.round(sPerKm % 60)).padStart(2, "0")}/km`;
export const hms = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.round(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
};
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const r1 = (x: number) => Math.round(x * 10) / 10;

export function computeFromRows(rows: Row[], today: string, maxHr: number | null): Omit<Capabilities, "vo2max" | "fc_max"> {
  const runs = rows.filter((r) => r.sport === "running" && (r.distance_m ?? 0) > 500);
  const dates = rows.map((r) => r.local_date).sort();

  // Volumen: últimas 8 semanas completas
  const ws = weekStart(today);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(ws, -7 * (i + 1)));
  const firstWeek = dates[0] ? weekStart(dates[0]) : ws;
  const validWeeks = weeks.filter((w) => w >= firstWeek);
  const kmByWeek = validWeeks.map((w) => runs.filter((r) => r.local_date >= w && r.local_date < addDays(w, 7)).reduce((s, r) => s + (r.distance_m ?? 0) / 1000, 0));
  const runsByWeek = validWeeks.map((w) => runs.filter((r) => r.local_date >= w && r.local_date < addDays(w, 7)).length);

  // Tirada larga: últimas 12 semanas
  const recent = runs.filter((r) => r.local_date >= addDays(today, -84));
  const long = [...recent].sort((a, b) => (b.distance_m ?? 0) - (a.distance_m ?? 0))[0];

  // Rodaje suave típico: carreras de 4 km o más con FC media por debajo del ~82 % de la máxima
  const easyCap = maxHr ? maxHr * 0.82 : null;
  const easy = recent.filter((r) => (r.distance_m ?? 0) >= 4000 && r.avg_speed && (easyCap == null || (r.avg_hr != null && r.avg_hr <= easyCap)));
  const easyPace = median(easy.map((r) => 1000 / (r.avg_speed as number)));
  const easyHr = median(easy.map((r) => r.avg_hr).filter((x): x is number => x != null));

  // Mejores marcas: los "tramos más rápidos" que calcula Garmin en cada actividad
  const best = new Map<number, Best>();
  for (const r of runs) {
    const l = r.raw?.list ?? {};
    for (const [k, v] of Object.entries(l)) {
      const m = k.match(/^fastestSplit_(\d+)$/);
      if (!m || typeof v !== "number" || v <= 0) continue;
      const d = Number(m[1]);
      const name = DIST_NAMES[d];
      if (!name) continue;
      const prev = best.get(d);
      if (!prev || v < prev.segundos) best.set(d, { distancia: name, metros: d, segundos: v, fecha: r.local_date });
    }
    // Si no viene el tramo, la actividad entera cuando mide justo esa distancia
    const dist = r.distance_m ?? 0;
    for (const d of [5000, 10000, 21097, 42195]) {
      if (dist >= d * 0.995 && dist <= d * 1.03 && r.duration_s) {
        const t = (r.duration_s * d) / dist;
        const key = d === 21097 && best.has(21098) ? 21098 : d;
        const prev = best.get(key);
        if (!prev || t < prev.segundos) best.set(key, { distancia: DIST_NAMES[d], metros: d, segundos: t, fecha: r.local_date });
      }
    }
  }

  // Tipos de entreno según Garmin (último año)
  const tipos = new Map<string, number>();
  for (const r of runs) {
    const lab = String(r.raw?.list?.trainingEffectLabel ?? "");
    if (LABELS[lab]) tipos.set(LABELS[lab], (tipos.get(LABELS[lab]) ?? 0) + 1);
  }

  // Otros deportes por semana (últimas 8 semanas)
  const from8 = addDays(ws, -56);
  const others = new Map<string, number>();
  for (const r of rows.filter((x) => x.sport !== "running" && x.sport !== "other" && x.local_date >= from8)) others.set(r.sport, (others.get(r.sport) ?? 0) + 1);
  const nW = Math.max(1, validWeeks.length);

  return {
    desde: dates[0] ?? null,
    actividades: rows.length,
    carreras: runs.length,
    km_semana_media: kmByWeek.length ? r1(kmByWeek.reduce((a, b) => a + b, 0) / kmByWeek.length) : null,
    km_semana_max: kmByWeek.length ? r1(Math.max(...kmByWeek)) : null,
    carreras_semana: runsByWeek.length ? r1(runsByWeek.reduce((a, b) => a + b, 0) / runsByWeek.length) : null,
    tirada_larga: long && long.avg_speed ? { km: r1((long.distance_m ?? 0) / 1000), ritmo: pace(1000 / long.avg_speed), fecha: long.local_date } : null,
    rodaje: easyPace ? { ritmo: pace(easyPace), fc: easyHr, n: easy.length } : null,
    mejores: [...best.values()].sort((a, b) => a.metros - b.metros),
    tipos: [...tipos.entries()].map(([tipo, n]) => ({ tipo, n })).sort((a, b) => b.n - a.n),
    otros: [...others.entries()].map(([s, n]) => ({ deporte: sportLabel(s), por_semana: r1(n / nW) })).sort((a, b) => b.por_semana - a.por_semana),
  };
}

export async function latestVo2(): Promise<number | null> {
  if ((await usingIntervals())) return icuVo2().catch(() => null);
  try {
    const today = localDate();
    const res = await garminGet(`/metrics-service/metrics/maxmet/daily/${addDays(today, -90)}/${today}`);
    const arr = Array.isArray(res) ? res : [];
    for (let i = arr.length - 1; i >= 0; i--) {
      const v = (arr[i] as { generic?: { vo2MaxPreciseValue?: number; vo2MaxValue?: number } })?.generic;
      const x = v?.vo2MaxPreciseValue ?? v?.vo2MaxValue;
      if (typeof x === "number" && x > 0) return Math.round(x * 10) / 10;
    }
  } catch { /* sin dato */ }
  return null;
}

export async function computeCapabilities(): Promise<Capabilities> {
  const today = localDate();
  const { data } = await db().from("activities").select("sport,local_date,distance_m,duration_s,avg_hr,avg_speed,raw").gte("local_date", addDays(today, -365)).order("local_date");
  const athlete = await getAthlete();
  const base = computeFromRows((data || []) as Row[], today, athlete.max_hr ?? null);
  let vo2 = await latestVo2();
  if (vo2 == null) {
    const withVo2 = ((data || []) as Row[]).map((r) => r.raw?.list?.vO2MaxValue).filter((x): x is number => typeof x === "number" && x > 0);
    vo2 = withVo2.length ? withVo2[withVo2.length - 1] : null;
  }
  return { ...base, vo2max: vo2, fc_max: athlete.max_hr ?? null };
}

/** El resumen en texto, para "Sobre ti" (lo que el entrenador lee siempre). */
export function capabilitiesText(c: Capabilities): string {
  if (!c.actividades) return "LO QUE DICE SU RELOJ: aún no hay actividades.";
  const l: string[] = [`LO QUE DICE SU RELOJ (al empezar con la app; datos desde ${c.desde}, ${c.actividades} actividades, ${c.carreras} de carrera)`];
  if (c.km_semana_media != null) l.push(`- Volumen de carrera (últimas 8 semanas): ${c.km_semana_media} km/semana de media, máximo ${c.km_semana_max} km; ${c.carreras_semana} salidas por semana.`);
  if (c.tirada_larga) l.push(`- Tirada más larga (últimas 12 semanas): ${c.tirada_larga.km} km a ${c.tirada_larga.ritmo} (${c.tirada_larga.fecha}).`);
  if (c.rodaje) l.push(`- Rodaje suave típico: ${c.rodaje.ritmo}${c.rodaje.fc ? ` con ${c.rodaje.fc} ppm` : ""} (${c.rodaje.n} rodajes).`);
  if (c.mejores.length) l.push(`- Mejores tramos registrados en su reloj: ${c.mejores.map((b) => `${b.distancia} ${hms(b.segundos)} (${b.fecha})`).join(" · ")}. Son tramos dentro de entrenos o carreras, no siempre marcas oficiales.`);
  if (c.vo2max) l.push(`- VO2máx (reloj): ${c.vo2max}.`);
  if (c.fc_max) l.push(`- FC máx.: ${c.fc_max}.`);
  if (c.tipos.length) l.push(`- Tipos de entreno según el reloj: ${c.tipos.map((t) => `${t.tipo} ${t.n}`).join(", ")}.`);
  if (c.otros.length) l.push(`- Otros deportes (por semana): ${c.otros.map((o) => `${o.deporte} ${o.por_semana}`).join(", ")}.`);
  return l.join("\n");
}
