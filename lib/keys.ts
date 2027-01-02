import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { db } from "./db";
import { env } from "./env";
import { currentAccount, currentUserId } from "./user";
import { isOldCopy } from "./multi/moved";

/** Las claves de cada persona. Van cifradas en la base de datos; la llave está solo en el servidor (AUTH_SECRET). */
export interface Keys { garmin?: string; intervals?: string; intervals_id?: string; gemini?: string; anthropic?: string; /** de dónde salen sus entrenos, si lo fuerza */ fuente?: string }
export const KEY_NAMES = ["garmin", "intervals", "intervals_id", "gemini", "anthropic", "fuente"] as const;

const master = () => Buffer.from(hkdfSync("sha256", env.authSecret, "runia", "claves-v1", 32));
// El identificador de la persona va dentro del cifrado: las claves de uno no se pueden abrir como si fueran de otro
export function seal(keys: Keys, id: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", master(), iv).setAAD(Buffer.from(id));
  const body = Buffer.concat([c.update(JSON.stringify(keys), "utf8"), c.final()]);
  return `v1.${Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url")}`;
}
export function open(text: string, id: string): Keys {
  const b = Buffer.from(text.split(".")[1] ?? "", "base64url"), d = createDecipheriv("aes-256-gcm", master(), b.subarray(0, 12)).setAAD(Buffer.from(id));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
}

const e = (n: string) => process.env[n]?.trim() || undefined;
/** Las que se pusieron en Vercel: valen para el dueño (y en las copias antiguas). */
export const envKeys = (): Keys => ({ garmin: e("GARMIN_API_KEY"), intervals: e("INTERVALS_API_KEY"), intervals_id: e("INTERVALS_ATHLETE_ID"), gemini: e("GEMINI_API_KEY"), anthropic: e("ANTHROPIC_API_KEY"), fuente: e("DATA_SOURCE")?.toLowerCase() });

const memo = new Map<string, { at: number; k: Keys }>();
export async function userKeys(): Promise<Keys> {
  if (isOldCopy()) return envKeys();
  const id = await currentUserId(), hit = memo.get(id);
  if (hit && Date.now() - hit.at < 5000) return hit.k;
  const { data, error } = await db().from("claves").select("cifrado").maybeSingle();
  if (error) throw new Error(error.message);
  let own: Keys = {};
  if (data?.cifrado) try { own = open(data.cifrado, id); } catch { console.error("[claves] no se pueden abrir: ¿ha cambiado AUTH_SECRET?"); }
  const base = (await currentAccount()).rol === "dueno" ? envKeys() : {};
  const k: Keys = { ...base, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v)) };
  if (memo.size > 200) memo.clear();
  memo.set(id, { at: Date.now(), k });
  return k;
}

/** Guarda solo las que se pasan (una cadena vacía la quita). */
export async function saveKeys(patch: Keys): Promise<void> {
  const id = await currentUserId();
  const { data } = await db().from("claves").select("cifrado").maybeSingle();
  let own: Keys = {};
  if (data?.cifrado) try { own = open(data.cifrado, id); } catch { /* se empieza de cero */ }
  const next = Object.fromEntries(Object.entries({ ...own, ...patch }).filter(([k, v]) => (KEY_NAMES as readonly string[]).includes(k) && v)) as Keys;
  const { error } = await db().from("claves").upsert({ cifrado: seal(next, id), cambiada: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  memo.delete(id);
}
