import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";

/** Cuando la sesión ya no vale (contraseña cambiada, acceso en pausa…): se borra y se vuelve a entrar. */
export async function GET(request: Request) {
  const res = NextResponse.redirect(new URL("/login", request.url), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
