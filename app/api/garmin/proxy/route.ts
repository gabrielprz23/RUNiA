import { NextResponse } from "next/server";
import { internalToken, safeEqual } from "@/lib/auth";
import { garminGetDirect, garminGetBytesDirect } from "@/lib/garmin";
import { asUser } from "@/lib/user";

// Esta función corre en Washington (iad1, ver vercel.json): desde ahí Garmin sí da el token.
// Solo la usa la propia app (cabecera secreta); no es pública.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

function allowed(request: Request): boolean {
  try { return safeEqual(request.headers.get("x-runia-secret") || "", internalToken()); } catch { return false; }
}

/** Comprobación sin datos: en qué región corre esta función. */
export async function GET() {
  return NextResponse.json({ region: process.env.VERCEL_REGION ?? "local" });
}

export async function POST(request: Request) {
  const user = request.headers.get("x-runia-user");
  if (!allowed(request) || !user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return asUser(user, () => serve(request));
}

async function serve(request: Request) {
  const b = await request.json().catch(() => null);
  const path = typeof b?.path === "string" ? b.path : "";
  // Solo rutas de la API de Garmin (nada de URLs completas)
  if (!/^\/[\w\-/.]+$/.test(path)) return NextResponse.json({ error: "Ruta no válida" }, { status: 400 });
  try {
    if (b.bytes) {
      const buf = await garminGetBytesDirect(path);
      return new Response(buf as unknown as BodyInit, { headers: { "Content-Type": "application/octet-stream" } });
    }
    const params = b.params && typeof b.params === "object" ? (b.params as Record<string, string | number>) : undefined;
    return NextResponse.json({ data: await garminGetDirect(path, params) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
