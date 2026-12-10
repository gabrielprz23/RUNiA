import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "runia_session";

function secret(): string {
  const s = process.env.AUTH_SECRET?.trim();
  if (!s || s.length < 32) throw new Error("AUTH_SECRET debe tener al menos 32 caracteres");
  return s;
}

/** El valor de la cookie depende de la contraseña: si la cambias, se cierran todas las sesiones. */
export function sessionToken(): string {
  const pwd = process.env.APP_PASSWORD?.trim() || "";
  return createHmac("sha256", secret()).update(`runia-session:${pwd}`).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function isValidSession(cookieValue: string | undefined): boolean {
  if (!cookieValue) return false;
  try {
    return safeEqual(cookieValue, sessionToken());
  } catch {
    return false;
  }
}

export function checkPassword(input: string): boolean {
  const pwd = process.env.APP_PASSWORD?.trim();
  if (!pwd) return false;
  const a = createHmac("sha256", "runia-pw").update(input).digest();
  const b = createHmac("sha256", "runia-pw").update(pwd).digest();
  return timingSafeEqual(a, b);
}
