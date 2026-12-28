import { NextResponse } from "next/server";
import { checkPassword, sessionToken, SESSION_COOKIE } from "@/lib/auth";
import { clientIp, tryLogin } from "@/lib/attempts";

export async function POST(request: Request) {
  const form = await request.formData();
  const password = String(form.get("password") || "");
  const url = new URL(request.url);
  const back = (error: string) => NextResponse.redirect(new URL(`/login?error=${error}`, url), 303);
  let attempt;
  try { attempt = await tryLogin(clientIp(request)); } catch (e) { console.error("[login]", (e as Error).message); return back("espera"); }
  if (!attempt.allowed) return back("intentos");
  if (!checkPassword(password)) return back("1");
  await attempt.ok().catch(() => null);
  const res = NextResponse.redirect(new URL("/", url), 303);
  res.cookies.set(SESSION_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
