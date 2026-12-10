import { NextResponse } from "next/server";
import { probeGemini } from "@/lib/ai";
import { env } from "@/lib/env";

export const maxDuration = 60;

// Diagnóstico: prueba cada modelo de Gemini con una pregunta mínima.
export async function GET() {
  let key = "falta";
  try { key = env.geminiKey ? `configurada (${env.geminiKey.length} caracteres)` : "falta"; } catch { key = "falta"; }
  const results = key === "falta" ? [] : await probeGemini();
  return NextResponse.json({ proveedor: env.aiProvider, clave_gemini: key, pensamiento: process.env.GEMINI_THINKING || "low", modelos: results }, { headers: { "Cache-Control": "no-store" } });
}
