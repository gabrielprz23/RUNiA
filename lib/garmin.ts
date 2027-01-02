import "server-only";
import { internalToken } from "./auth";
import { kvGet, kvSet } from "./db";
import { userKeys } from "./keys";
import { currentUserId } from "./user";
import { isOldCopy } from "./multi/moved";

// Endpoints tomados del cliente oficial de Garmin (github.com/garmin/connect-personal-api-python)
const BASE = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const REFRESH_WINDOW_S = 60 * 60;

type Json = unknown;
interface CachedToken { token: string; exp: number }

function jwtExp(token: string): number {
  try {
    const payload = token.split(".")[1];
    const json = JSON.parse(Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return Number(json.exp) || Math.floor(Date.now() / 1000) + 3600;
  } catch {
    return Math.floor(Date.now() / 1000) + 3600;
  }
}

async function fetchNewToken(): Promise<CachedToken> {
  const key = (await userKeys()).garmin;
  if (!key) throw new Error("Falta tu clave de Garmin");
  const res = await fetch(BASE + TOKEN_PATH, {
    method: "POST",
    headers: { Accept: "*/*", Authorization: `ApiKey ${key}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`Garmin no ha dado el token (${res.status}). ¿La clave es correcta y no ha caducado? ${text}`);
  }
  const token = (await res.text()).trim();
  const cached = { token, exp: jwtExp(token) };
  await kvSet("garmin_token", cached);
  return cached;
}

async function getToken(force = false): Promise<string> {
  if (!force) {
    const cached = await kvGet<CachedToken>("garmin_token");
    if (cached && cached.exp - Date.now() / 1000 > REFRESH_WINDOW_S) return cached.token;
  }
  return (await fetchNewToken()).token;
}

export async function garminGetDirect(path: string, params?: Record<string, string | number>): Promise<Json> {
  const qs = params ? "?" + new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString() : "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getToken(attempt > 0);
    const res = await fetch(BASE + path + qs, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status === 401 && attempt === 0) continue;
    if (!res.ok) {
      const text = (await res.text()).slice(0, 300);
      throw new Error(`Garmin ${path} → ${res.status} ${text}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  throw new Error(`Garmin ${path}: no autorizado`);
}

export async function garminGetBytesDirect(path: string): Promise<Uint8Array> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getToken(attempt > 0);
    const res = await fetch(BASE + path, {
      headers: { Accept: "application/zip, application/x-zip-compressed, application/octet-stream", Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status === 401 && attempt === 0) continue;
    if (!res.ok) throw new Error(`Garmin ${path} → ${res.status}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    if (!buf.length) throw new Error("Archivo vacío");
    return buf;
  }
  throw new Error(`Garmin ${path}: no autorizado`);
}

// ---------- Paso por Washington ----------
// Desde el 4-dic-2026 Garmin no da el token a peticiones desde muchos centros de datos (responde 500 vacío),
// pero desde Washington (iad1, AWS us-east-1) sí. La app vive en Europa (más rápida con Supabase), así que
// las llamadas a Garmin pasan por /api/garmin/proxy, que está fijada en iad1 (vercel.json).
const PROXY_REGION = "iad1";

function proxyUrl(): string | null {
  if ((process.env.GARMIN_VIA || "").trim().toLowerCase() === "direct") return null;
  const region = process.env.VERCEL_REGION;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (!region || region === PROXY_REGION || !host) return null; // ya estamos en Washington, o en local
  return `https://${host}/api/garmin/proxy`;
}

async function viaProxy(url: string, body: { path: string; params?: Record<string, string | number>; bytes?: boolean }): Promise<Response> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-runia-secret": internalToken(), ...(isOldCopy() ? {} : { "x-runia-user": await currentUserId() }) },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(55000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || `Garmin (vía Washington) → ${res.status}`);
  }
  return res;
}

export async function garminGet(path: string, params?: Record<string, string | number>): Promise<Json> {
  const url = proxyUrl();
  if (!url) return garminGetDirect(path, params);
  const data = await (await viaProxy(url, { path, params })).json();
  return data.data ?? null;
}

export async function garminGetBytes(path: string): Promise<Uint8Array> {
  const url = proxyUrl();
  if (!url) return garminGetBytesDirect(path);
  const buf = new Uint8Array(await (await viaProxy(url, { path, bytes: true })).arrayBuffer());
  if (!buf.length) throw new Error("Archivo vacío");
  return buf;
}

export const garmin = {
  searchActivities: (startDate: string, endDate: string, limit = 50) =>
    garminGet("/activitylist-service/activities/search/activities", { start: 0, limit, startDate, endDate }),
  /** Todo el año, mes a mes (así nunca se llega al límite por página). */
  yearActivities: async (year: string, to: string) => {
    const out: Record<string, unknown>[] = [];
    for (let q = 0; q < 12; q += 4) {
      const part = await Promise.all([0, 1, 2, 3].map(async (i) => {
        const m = String(q + i + 1).padStart(2, "0"), from = `${year}-${m}-01`;
        if (from > to) return [];
        const end = new Date(Date.UTC(Number(year), q + i + 1, 0)).toISOString().slice(0, 10);
        const ask = () => garminGet("/activitylist-service/activities/search/activities", { start: 0, limit: 200, startDate: from, endDate: end < to ? end : to });
        return asArray(await ask().catch(async () => { await new Promise((r) => setTimeout(r, 1500)); return ask(); }));
      }));
      out.push(...part.flat());
    }
    return out;
  },
  activity: (id: number | string) => garminGet(`/activity-service/activity/${id}`),
  dailySummaries: (startDate: string, endDate: string) =>
    garminGet("/usersummary-service/v2/dailysummaries", { startDate, endDate }),
  hrvDaily: (startDate: string, endDate: string) => garminGet(`/hrv-service/hrv/daily/${startDate}/${endDate}`),
  sleepSummaries: (startDate: string, endDate: string) =>
    garminGet("/sleep-service/sleep/dailySleepSummariesByDate", { startDate, endDate }),
  heartRateZones: () => garminGet("/biometric-service/heartRateZones/v2"),
  bodyBatteryDaily: (startDate: string, endDate: string) =>
    garminGet("/wellness-service/wellness/bodyBattery/reports/daily", { startDate, endDate }),
  dailyHeartRate: (date: string) => garminGet("/wellness-service/wellness/dailyHeartRate", { date }),
};

// ---------- Utilidades para leer respuestas cuya forma exacta puede variar ----------

export function asArray(value: Json): Record<string, unknown>[] {
  if (Array.isArray(value)) return value as Record<string, unknown>[];
  if (value && typeof value === "object") {
    for (const key of ["activityList", "activities", "data", "items", "results"]) {
      const v = (value as Record<string, unknown>)[key];
      if (Array.isArray(v)) return v as Record<string, unknown>[];
    }
  }
  return [];
}

/** Busca todos los objetos con calendarDate dentro de una respuesta y los agrupa por fecha. */
export function recordsByDate(value: Json): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  const visit = (v: unknown, depth: number) => {
    if (depth > 5 || v == null) return;
    if (Array.isArray(v)) return v.forEach((x) => visit(x, depth + 1));
    if (typeof v === "object") {
      const o = v as Record<string, unknown>;
      const raw = [o.calendarDate, o.date, o.summaryDate, o.calendarDay].find((x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}/.test(x)) as string | undefined;
      const date = raw ? raw.slice(0, 10) : null;
      if (date) out.set(date, { ...(out.get(date) || {}), ...o });
      for (const child of Object.values(o)) if (child && typeof child === "object") visit(child, depth + 1);
    }
  };
  visit(value, 0);
  return out;
}

/** Devuelve el primer valor numérico encontrado para alguna de las claves (busca hasta 3 niveles). */
export function pickNum(obj: unknown, ...keys: string[]): number | null {
  const visit = (v: unknown, depth: number): number | null => {
    if (!v || typeof v !== "object" || depth > 3) return null;
    const o = v as Record<string, unknown>;
    for (const k of keys) {
      const x = o[k];
      if (typeof x === "number" && Number.isFinite(x)) return x;
      if (x && typeof x === "object" && typeof (x as Record<string, unknown>).value === "number") {
        return (x as Record<string, number>).value;
      }
    }
    for (const child of Object.values(o)) {
      if (child && typeof child === "object" && !Array.isArray(child)) {
        const r = visit(child, depth + 1);
        if (r != null) return r;
      }
    }
    return null;
  };
  return visit(obj, 0);
}

export function pickStr(obj: unknown, ...keys: string[]): string | null {
  if (!obj || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;
  for (const k of keys) if (typeof o[k] === "string" && o[k]) return o[k] as string;
  return null;
}

/** Máximo de Body Battery a partir de las listas de valores [hora, nivel] que manda Garmin. */
export function bodyBatteryMax(obj: unknown): number | null {
  let best: number | null = null;
  const visit = (v: unknown, depth: number) => {
    if (!v || depth > 4) return;
    if (Array.isArray(v)) {
      if (v.length >= 2 && typeof v[0] === "number" && v[0] > 1e9) {
        // [marca de tiempo, nivel] o [marca de tiempo, estado, nivel, versión]
        const level = v.slice(1).find((x) => typeof x === "number" && x >= 0 && x <= 100) as number | undefined;
        if (level != null) best = Math.max(best ?? 0, level);
        return;
      }
      v.forEach((x) => visit(x, depth + 1));
      return;
    }
    if (typeof v === "object") for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (/bodyBattery.*(Values|Array)|values/i.test(k) || typeof x === "object") visit(x, depth + 1);
    }
  };
  visit(obj, 0);
  return best;
}
