import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isLegacySession, makeSession, readSession, SESSION_COOKIE, SESSION_DAYS, sessionCookie } from "./lib/auth";
import { isOldCopy, isOldHome } from "./lib/multi/moved";

const PUBLIC = ["/login", "/direccion", "/salir", "/invitacion/", "/api/login", "/api/cuenta/", "/api/importar", "/api/cron/", "/api/garmin/proxy", "/manifest.webmanifest", "/sw.js", "/maplibre-gl-worker.mjs"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isOldHome(request.headers.get("host")) && !pathname.startsWith("/api/") && !/\.\w+$/.test(pathname)) return NextResponse.rewrite(new URL("/direccion", request.url));
  if (PUBLIC.some((p) => pathname === p || (p.endsWith("/") && pathname.startsWith(p)))) return NextResponse.next();
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (isOldCopy()) {
    if (isLegacySession(cookie)) return NextResponse.next();
  } else {
    const s = readSession(cookie);
    if (s) {
      const res = NextResponse.next();
      // Si usa la app, la sesión no caduca: se renueva una vez al mes
      if (s.exp * 1000 - Date.now() < (SESSION_DAYS - 30) * 864e5) res.cookies.set(SESSION_COOKIE, makeSession(s.id, s.sesion), sessionCookie(request.nextUrl.protocol === "https:"));
      return res;
    }
  }
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons/|fonts/|favicon.ico|apple-touch-icon.png).*)"],
};
