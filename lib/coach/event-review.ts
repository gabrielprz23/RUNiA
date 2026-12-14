import "server-only";
import { db } from "../db";
import { generateJson } from "../ai";
import { daysBetween, localDate } from "../dates";
import { sendPush } from "../push";
import type { RaceEvent } from "../kvdata";
import { buildContext } from "./context";
import { COACH_SYSTEM, eventReviewInstructions } from "./prompts";
import { resolveRefs, type PlanChange } from "./plan-changes";
import type { Proposal } from "./chat";

interface EventReviewResponse { mensaje: string; aviso?: string | null; propuesta?: { cambios_plan?: PlanChange[] } | null }

/**
 * Al apuntar (o cambiar) una carrera, el entrenador escribe solo su valoración:
 * si da tiempo a prepararla, cómo encaja con su objetivo y, si cae cerca, una propuesta para el plan
 * (con botón: no se cambia nada hasta que él acepta).
 */
export async function reviewEvent(ev: RaceEvent, cambio: "nuevo" | "cambiado" = "nuevo"): Promise<void> {
  const today = localDate();
  if (ev.date < today) return;
  const ctx = await buildContext({ messages: 10 });
  const r = await generateJson<EventReviewResponse>({
    system: COACH_SYSTEM,
    messages: [{ role: "user", content: `CONTEXTO:\n${ctx.text}\n\n${eventReviewInstructions(ev, cambio, daysBetween(today, ev.date))}` }],
    maxTokens: 3000,
    thinking: "medium",
  });
  const mensaje = String(r.mensaje || "").trim();
  if (mensaje.length < 40) return;
  const alt = resolveRefs(r.propuesta?.cambios_plan, ctx.refs);
  const proposal: Proposal | null = alt.length ? { status: "pending", alt, asked: [] } : null;
  await db().from("messages").insert({ role: "coach", kind: "chat", content: mensaje, meta: { event_id: ev.id, ...(proposal ? { proposal } : {}) } });
  await sendPush(`RUNiA · ${ev.name}`, String(r.aviso || "").trim() || "Te he escrito qué opino de tu nueva carrera.", "/entrenador").catch(() => null);
}
