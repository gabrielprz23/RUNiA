import "server-only";
import { getAthlete } from "./kvdata";

/** Dónde entrena (lo pone en su perfil). Sin lugar, no hay previsión. */
async function home(): Promise<{ name: string; lat: number; lon: number } | null> {
  return (await getAthlete()).home ?? null;
}

/** Busca un lugar por su nombre (Open-Meteo, gratis y sin clave). */
export async function geocode(name: string): Promise<{ name: string; lat: number; lon: number } | null> {
  try {
    const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=es&format=json`, { next: { revalidate: 86400 } });
    const r = g.ok ? (await g.json()).results?.[0] : null;
    return r ? { name: r.name, lat: r.latitude, lon: r.longitude } : null;
  } catch {
    return null;
  }
}

export interface HourForecast { time: string; temp: number; feels: number; humidity: number }

export async function getForecast(): Promise<HourForecast[]> {
  try {
    const h0 = await home();
    if (!h0) return [];
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${h0.lat}&longitude=${h0.lon}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m&timezone=Europe%2FMadrid&forecast_days=3`;
    const res = await fetch(url, { next: { revalidate: 1800 } });
    if (!res.ok) return [];
    const data = await res.json();
    const h = data.hourly;
    return (h.time as string[]).map((time, i) => ({ time, temp: h.temperature_2m[i], feels: h.apparent_temperature[i], humidity: h.relative_humidity_2m[i] }));
  } catch {
    return [];
  }
}

/** Hora típica a la que entrena según el día y el turno. */
export function typicalHour(weekdayIdx: number, slot: string): number {
  if (slot === "manana") return 11;
  if (slot === "tarde") return 21;
  if (weekdayIdx === 5) return 9; // sábado, tirada por la mañana
  return 20;
}

export interface HeatAdvice { temp: number; feels: number; hour: number; level: "frio" | "normal" | "calor" | "mucho_calor"; text: string | null }

export function heatAdvice(forecast: HourForecast[], date: string, hour: number): HeatAdvice | null {
  const f = forecast.find((x) => x.time === `${date}T${String(hour).padStart(2, "0")}:00`);
  if (!f) return null;
  const t = Math.round(f.feels);
  if (t >= 28) return { temp: Math.round(f.temp), feels: t, hour, level: "mucho_calor", text: `Mucho calor (${t}°C de sensación a las ${hour}:00). Tu FC sube 10-15 ppm con calor: corre por pulsaciones, ritmo +15-25 s/km, y bebe. Si puedes, cambia la hora.` };
  if (t >= 23) return { temp: Math.round(f.temp), feels: t, hour, level: "calor", text: `Hará calor (${t}°C de sensación a las ${hour}:00). Cuenta con +10-15 ppm: ajusta el ritmo unos 10-15 s/km y no te agobies con el pulso.` };
  if (t <= 4) return { temp: Math.round(f.temp), feels: t, hour, level: "frio", text: `Frío (${t}°C de sensación a las ${hour}:00): calienta más de lo normal antes de meter ritmo.` };
  return { temp: Math.round(f.temp), feels: t, hour, level: "normal", text: null };
}

/** Previsión en el lugar de un evento, para las horas de carrera. Texto listo para el entrenador. */
export async function eventWeather(place: string | null, date: string, start: string | null, hours = 3): Promise<string | null> {
  try {
    const found = place ? await geocode(place) : null;
    const h0 = found ?? (await home());
    if (!h0) return null;
    const { lat, lon } = h0;
    const where = found ? found.name : `${h0.name} (no sé dónde es la carrera)`;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,wind_speed_10m&timezone=Europe%2FMadrid&start_date=${date}&end_date=${date}&wind_speed_unit=kmh`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const h = (await res.json()).hourly;
    const first = start ? Number(start.slice(0, 2)) : 9;
    const lines: string[] = [];
    for (let k = first; k < Math.min(24, first + hours); k++) {
      const i = (h.time as string[]).indexOf(`${date}T${String(k).padStart(2, "0")}:00`);
      if (i < 0) continue;
      lines.push(`${String(k).padStart(2, "0")}:00 → ${Math.round(h.temperature_2m[i])}°C (sensación ${Math.round(h.apparent_temperature[i])}°C), humedad ${h.relative_humidity_2m[i]}%, viento ${Math.round(h.wind_speed_10m[i])} km/h, prob. lluvia ${h.precipitation_probability[i] ?? "?"}%`);
    }
    if (!lines.length) return null;
    return `Previsión en ${where}${start ? "" : " (no sé la hora de salida; miro desde las 9:00)"}:\n${lines.join("\n")}`;
  } catch {
    return null;
  }
}
