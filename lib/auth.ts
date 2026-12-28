import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "runia_session";
export const SESSION_DAYS = 365;

function secret(): string {
  const s = process.env.AUTH_SECRET?.trim();
  if (!s || s.length < 32) throw new Error("AUTH_SECRET debe tener al menos 32 caracteres");
  return s;
}
const sign = (purpose: string, text: string) => createHmac("sha256", secret()).update(`${purpose}:${text}`).digest("base64url");

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// ---------- Sesión ----------
// La cookie dice quién es, hasta cuándo y qué "número de sesión" tenía su cuenta (si cambia la contraseña, deja de valer).
export interface Session { id: string; sesion: number; exp: number }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function makeSession(id: string, sesion: number, now = Date.now()): string {
  const body = `${id}.${sesion}.${Math.floor(now / 1000) + SESSION_DAYS * 86400}`;
  return `${body}.${sign("sesion", body)}`;
}
export function readSession(value: string | undefined | null, now = Date.now()): Session | null {
  const p = String(value ?? "").split(".");
  if (p.length !== 4 || !UUID.test(p[0])) return null;
  try { if (!safeEqual(p[3], sign("sesion", p.slice(0, 3).join(".")))) return null; } catch { return null; }
  const s = { id: p[0], sesion: Number(p[1]), exp: Number(p[2]) };
  return s.exp * 1000 > now && Number.isInteger(s.sesion) ? s : null;
}
export const sessionCookie = (secure: boolean) => ({ httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 86400 });

/** Contraseña entre los propios servidores de la app: derivada, para que la llave maestra no salga nunca. */
export const internalToken = () => sign("interno", "garmin");

/** Pase corto para una sola cosa (traer los datos desde una copia antigua). */
export function makePass(purpose: string, id: string, minutes: number, now = Date.now()): string {
  const body = `${id}.${Math.floor(now / 1000) + minutes * 60}`;
  return `${body}.${sign(`pase-${purpose}`, body)}`;
}
export function readPass(purpose: string, value: string | null | undefined, now = Date.now()): string | null {
  const p = String(value ?? "").split(".");
  if (p.length !== 3 || !UUID.test(p[0])) return null;
  return safeEqual(p[2], sign(`pase-${purpose}`, `${p[0]}.${p[1]}`)) && Number(p[1]) * 1000 > now ? p[0] : null;
}

// ---------- Contraseñas ----------
const derive = (pwd: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(pwd.normalize("NFKC"), salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(pwd: string): Promise<string> {
  const salt = randomBytes(16);
  return `s1.${salt.toString("base64url")}.${(await derive(pwd, salt)).toString("base64url")}`;
}
export async function verifyPassword(pwd: string, stored: string | null | undefined): Promise<boolean> {
  const [v, salt, key] = String(stored ?? "").split(".");
  // Aunque la cuenta no exista se hace el mismo trabajo: así el tiempo no delata qué correos hay
  const k = await derive(pwd, Buffer.from(salt || "AAAAAAAAAAAAAAAAAAAAAA", "base64url"));
  return v === "s1" && !!key && safeEqual(k.toString("base64url"), key);
}

// ---------- La contraseña única de antes (solo para activar la cuenta del dueño y en las copias antiguas) ----------
export function checkAppPassword(input: string): boolean {
  const pwd = process.env.APP_PASSWORD?.trim();
  if (!pwd) return false;
  return safeEqual(createHmac("sha256", "runia-pw").update(input).digest("hex"), createHmac("sha256", "runia-pw").update(pwd).digest("hex"));
}
/** La cookie de antes: en las copias antiguas sigue valiendo. */
export function isLegacySession(value: string | undefined): boolean {
  if (!value) return false;
  try { return safeEqual(value, legacyToken()); } catch { return false; }
}
export const legacyToken = () => createHmac("sha256", secret()).update(`runia-session:${process.env.APP_PASSWORD?.trim() || ""}`).digest("hex");
