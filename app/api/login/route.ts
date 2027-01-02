import { NextResponse } from "next/server";
import { checkAppPassword, legacyToken, makeSession, SESSION_COOKIE, sessionCookie } from "@/lib/auth";
import { login, UserError } from "@/lib/accounts";
import { clientIp, tryLogin } from "@/lib/attempts";
import { isOldCopy } from "@/lib/multi/moved";

export async function POST(request: Request) {
  const form = await request.formData(), url = new URL(request.url), secure = url.protocol === "https:";
  const password = String(form.get("password") || "");
  // Sin nombre de dirección: sirve igual en cualquiera
  const go = (path: string) => { const to = new URL(path, url); return new NextResponse(null, { status: 303, headers: { Location: to.pathname + to.search } }); };
  if (isOldCopy()) {
    const attempt = await tryLogin(clientIp(request)).catch(() => null);
    if (!attempt) return go("/login?error=No se ha podido entrar. Prueba en un minuto.");
    if (!attempt.allowed) return go("/login?error=Demasiados intentos. Espera 15 minutos.");
    if (!checkAppPassword(password)) return go("/login?error=Contraseña incorrecta");
    await attempt.ok().catch(() => null);
    const res = go("/");
    res.cookies.set(SESSION_COOKIE, legacyToken(), sessionCookie(secure));
    return res;
  }
  try {
    const a = await login(form.get("email"), password, clientIp(request));
    const res = go("/");
    res.cookies.set(SESSION_COOKIE, makeSession(a.id, a.sesion), sessionCookie(secure));
    return res;
  } catch (e) {
    return go(`/login?error=${encodeURIComponent(e instanceof UserError ? e.message : "No se ha podido entrar. Prueba otra vez.")}`);
  }
}
