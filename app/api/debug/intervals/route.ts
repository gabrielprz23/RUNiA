import { NextResponse } from "next/server";
import { kvGet } from "@/lib/db";
import { intervalsEnabled } from "@/lib/intervals";

export const dynamic = "force-dynamic";

/** Diagnóstico del envío al reloj (sin claves). */
export async function GET() {
  const [debug, error, format, index] = await Promise.all([kvGet("intervals_debug"), kvGet("intervals_last_error"), kvGet("intervals_format"), kvGet("intervals_index")]);
  return NextResponse.json({ conectado: intervalsEnabled(), formato: format ?? 0, ultimo_envio: debug, ultimo_error: error, enviados: index });
}
