import { NextResponse } from "next/server";
import { checkAppPassword, legacyToken, makeSession, SESSION_COOKIE, sessionCookie } from "@/lib/auth";
import { login, UserError } from "@/lib/accounts";
import { isOldCopy } from "@/lib/multi/moved";

export async function POST(request: Request) {
  const form = await request.formData(), url = new URL(request.url), secure = url.protocol === "https:";
  const password = String(form.get("password") || "");
  const go = (path: string) => NextResponse.redirect(new URL(path, url), 303);
  if (isOldCopy()) {
    if (!checkAppPassword(password)) return go("/login?error=Contraseña incorrecta");
    const res = go("/");
    res.cookies.set(SESSION_COOKIE, legacyToken(), sessionCookie(secure));
    return res;
  }
  try {
    const a = await login(form.get("email"), password, (request.headers.get("x-forwarded-for") || "").split(",")[0].trim());
    const res = go("/");
    res.cookies.set(SESSION_COOKIE, makeSession(a.id, a.sesion), sessionCookie(secure));
    return res;
  } catch (e) {
    return go(`/login?error=${encodeURIComponent(e instanceof UserError ? e.message : "No se ha podido entrar. Prueba otra vez.")}`);
  }
}
