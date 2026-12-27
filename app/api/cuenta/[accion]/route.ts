import { NextResponse } from "next/server";
import { makeSession, SESSION_COOKIE, sessionCookie } from "@/lib/auth";
import { activateOwner, changePassword, codeFrom, redeemInvite, UserError, type Account } from "@/lib/accounts";
import { sessionUserId } from "@/lib/user";
import { isOldCopy } from "@/lib/multi/moved";

/** activar: el dueño, la primera vez · invitacion: cuenta nueva o contraseña olvidada · clave: cambiar la contraseña. */
export async function POST(request: Request, { params }: { params: Promise<{ accion: string }> }) {
  if (isOldCopy()) return NextResponse.json({ error: "No disponible" }, { status: 404 });
  const { accion } = await params, b = await request.json().catch(() => ({}));
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  try {
    let a: Account;
    if (accion === "activar") a = await activateOwner(String(b.actual || ""), b.email, String(b.password || ""), ip);
    else if (accion === "invitacion") a = await redeemInvite(codeFrom(b.code), b.email, String(b.password || ""));
    else if (accion === "clave") {
      const id = await sessionUserId();
      if (!id) return NextResponse.json({ error: "Vuelve a entrar" }, { status: 401 });
      a = await changePassword(id, String(b.actual || ""), String(b.password || ""));
    } else return NextResponse.json({ error: "No existe" }, { status: 404 });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, makeSession(a.id, a.sesion), sessionCookie(new URL(request.url).protocol === "https:"));
    return res;
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[cuenta]", accion, (e as Error).message);
    return NextResponse.json({ error: "No se ha podido. Prueba otra vez en un minuto." }, { status: 500 });
  }
}
