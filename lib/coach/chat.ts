import "server-only";
import { applyPlanChanges, resolveRefs, type PlanChange } from "./plan-changes";
import { db } from "../db";
import { generateJson } from "../ai";
import { CHAT_INSTRUCTIONS, COACH_SYSTEM } from "./prompts";
import { buildContext } from "./context";

interface ChatResponse {
  respuesta: string;
  cambios_plan?: PlanChange[];
  propuesta?: { cambios_plan?: PlanChange[]; lo_que_pides?: PlanChange[] } | null;
  recordar?: string | null;
  adjunto_resumen?: string | null;
}

/** Foto o PDF que adjunta el atleta en el chat. Solo se guarda una miniatura y un resumen. */
export interface ChatAttachment { name: string; mimeType: string; base64: string; thumb: string | null }

/** Propuesta pendiente: el entrenador no aplica lo pedido y ofrece una alternativa. Él elige con un botón. */
export interface Proposal { status: "pending" | "alt" | "asked"; alt: PlanChange[]; asked: PlanChange[] }

export async function chatWithCoach(userText: string, attachment: ChatAttachment | null = null): Promise<{ reply: string; changes: number }> {
  const att = attachment ? { name: attachment.name, mimeType: attachment.mimeType, thumb: attachment.thumb } : null;
  const { data: userMsg } = await db().from("messages").insert({ role: "user", kind: "chat", content: userText, meta: att ? { attachment: att } : null }).select("id").single();
  const ctx = await buildContext({ messages: 30 });

  const attNote = attachment
    ? `\n\nADJUNTO: con su último mensaje te manda ${attachment.mimeType === "application/pdf" ? `un PDF ("${attachment.name}")` : "una foto"}. Míralo con atención y úsalo para responder (puede ser una captura de otra app, unos resultados, un plan, una analítica, una molestia…). Pon en "adjunto_resumen" en 1-2 frases qué es y los datos importantes, para recordarlo después.`
    : "";
  const res = await generateJson<ChatResponse>({
    system: COACH_SYSTEM,
    messages: [{ role: "user", content: `CONTEXTO:\n${ctx.text}\n\n${CHAT_INSTRUCTIONS}${attNote}` }],
    maxTokens: 3500,
    images: attachment ? [{ mimeType: attachment.mimeType, base64: attachment.base64 }] : undefined,
  });
  if (att && userMsg?.id && res.adjunto_resumen) {
    await db().from("messages").update({ meta: { attachment: { ...att, resumen: String(res.adjunto_resumen).slice(0, 500) } } }).eq("id", userMsg.id);
  }

  // Lo razonable se aplica ya; si el entrenador propone otra cosa, se guarda para que él elija
  const alt = resolveRefs(res.propuesta?.cambios_plan, ctx.refs);
  const asked = resolveRefs(res.propuesta?.lo_que_pides, ctx.refs);
  const proposal: Proposal | null = alt.length ? { status: "pending", alt, asked } : null;
  const changes = proposal ? 0 : await applyPlanChanges(resolveRefs(res.cambios_plan, ctx.refs));

  if (res.recordar && res.recordar.trim()) {
    const { data: p } = await db().from("profile").select("coach_notes").eq("id", 1).single();
    const line = `- ${new Date().toISOString().slice(0, 10)}: ${res.recordar.trim()}`;
    await db().from("profile").update({ coach_notes: [p?.coach_notes, line].filter(Boolean).join("\n") }).eq("id", 1);
  }

  const reply = res.respuesta?.trim() || "No he podido responder ahora mismo, prueba otra vez.";
  const meta = proposal ? { proposal } : changes ? { plan_changes: changes } : null;
  await db().from("messages").insert({ role: "coach", kind: "chat", content: reply, meta });
  return { reply, changes };
}
