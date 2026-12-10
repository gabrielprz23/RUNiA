import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { generateJson } from "@/lib/ai";
import { buildContext } from "@/lib/coach/context";
import { COACH_SYSTEM, FIRST_ASSESSMENT_INSTRUCTIONS } from "@/lib/coach/prompts";

export const maxDuration = 60;

/** Bienvenida: la primera valoración del entrenador (va al chat) y sus objetivos. */
export async function POST() {
  return run(true);
}

// Vista previa (no guarda nada): /api/onboarding/coach
export async function GET() {
  return run(false);
}

async function run(save: boolean) {
  try {
    const ctx = await buildContext({ messages: 2 });
    const r = await generateJson<{ mensaje: string; objetivos?: string }>({
      system: COACH_SYSTEM,
      messages: [{ role: "user", content: `CONTEXTO:\n${ctx.text}\n\n${FIRST_ASSESSMENT_INSTRUCTIONS}` }],
      maxTokens: 3000,
      thinking: "medium",
    });
    const mensaje = String(r.mensaje || "").trim();
    if (mensaje.length < 100) throw new Error("El entrenador no ha devuelto la valoración");
    if (!save) return new NextResponse(`${mensaje}\n\n--- OBJETIVOS ---\n${r.objetivos ?? ""}`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    await db().from("messages").insert({ role: "coach", kind: "chat", content: mensaje, meta: { bienvenida: true } });
    const objetivos = String(r.objetivos || "").trim();
    if (objetivos) {
      const { data } = await db().from("profile").select("goals").eq("id", 1).single();
      const prev = String(data?.goals || "").trim();
      await db().from("profile").update({ goals: [objetivos, prev && `(Lo que dijo al empezar)\n${prev}`].filter(Boolean).join("\n\n") }).eq("id", 1);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
