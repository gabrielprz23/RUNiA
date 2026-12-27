import { NextResponse } from "next/server";
import { kvGet } from "@/lib/db";
import { intervalsEnabled } from "@/lib/intervals";

import { getSentIndex } from "@/lib/intervals";

export const dynamic = "force-dynamic";

/** Diagnóstico del envío al reloj (sin claves). */
export async function GET() {
  const [debug, error, format, index] = await Promise.all([kvGet("intervals_debug"), kvGet("intervals_last_error"), kvGet("intervals_format_v2"), kvGet("intervals_index")]);
  // Cada sesión mandada: cómo es en la app y si en Intervals.icu ha quedado igual
  const sesiones = Object.values(await getSentIndex()).sort((a, b) => a.date.localeCompare(b.date)).map((s) => ({ fecha: s.date, pasos: s.line ?? null, igual_en_el_reloj: s.ok === true ? "sí" : s.ok === false ? `NO: ${s.why}` : "sin comprobar" }));
  return NextResponse.json({ sesiones: sesiones.length ? sesiones : "No hay próximas sesiones de carrera enviadas", conectado: (await intervalsEnabled()), formato: format ?? 0, ultimo_envio: debug, ultimo_error: error, enviados: index }, { headers: { "content-type": "application/json; charset=utf-8" } });
}
