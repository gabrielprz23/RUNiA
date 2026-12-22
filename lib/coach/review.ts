import "server-only";
import { db, kvSet } from "../db";
import { localDate } from "../dates";
import { generateJson } from "../ai";
import { COACH_SYSTEM, REVIEW_INSTRUCTIONS } from "./prompts";
import { buildContext } from "./context";
import { estimateRace } from "../race-estimate";
import { hybridFormat } from "../hybrid-race";
import { getEvents, pickNextEvent } from "../kvdata";

interface ReviewResponse {
  mensaje: string;
  notas_entrenador?: string | null;
  cumplimiento_pct: number | null;
  prediccion: { carrera: string; tiempo: string; rango: string; motivo: string } | null;
  objetivos?: string | null;
  novedades_historial?: string[] | null;
}

export async function weeklyReview(): Promise<string> {
  const ctx = await buildContext({ messages: 20 });
  const r = await generateJson<ReviewResponse>({
    system: COACH_SYSTEM,
    messages: [{ role: "user", content: `CONTEXTO:\n${ctx.text}\n\n${REVIEW_INSTRUCTIONS}` }],
    maxTokens: 3000,
    thinking: "medium",
  });
  const mensaje = (r.mensaje || "").trim();
  if (mensaje) {
    await db().from("messages").insert({ role: "coach", kind: "weekly", content: mensaje, meta: { cumplimiento_pct: r.cumplimiento_pct ?? null } });
  }
  // En carreras de asfalto la estimación se calcula (lib/predict.ts); la de la IA solo vale para el resto (trail, HYROX…)
  const next = pickNextEvent(await getEvents(), localDate());
  const calculated = next ? await estimateRace(next).catch(() => null) : null;
  if (r.prediccion?.tiempo && !calculated && !(next && hybridFormat(next.distance, next.name))) await kvSet("prediction", { ...r.prediccion, at: new Date().toISOString() });
  // Cada domingo reordena y resume lo que sabe de ti (para que no crezca sin control)
  const notas = (r.notas_entrenador || "").trim();
  if (notas.length > 20 && notas.split("\n").filter((l) => l.trim().startsWith("-")).length >= 2) {
    const { data: p } = await db().from("profile").select("coach_notes").eq("id", 1).single();
    await kvSet(`coach_notes_backup:${new Date().toISOString().slice(0, 10)}`, p?.coach_notes ?? null);
    await db().from("profile").update({ coach_notes: notas }).eq("id", 1);
  }
  await updateKnowledge(r).catch(() => null);
  return mensaje;
}

/** Mantiene al día "Lo que sabe tu entrenador": objetivos cuando caducan y novedades en el historial. */
async function updateKnowledge(r: ReviewResponse): Promise<void> {
  const { data: p } = await db().from("profile").select("goals,about").eq("id", 1).single();
  const today = localDate();
  const patch: { goals?: string; about?: string } = {};
  const cambios: string[] = [];

  const goals = (r.objetivos || "").trim();
  if (goals.length > 30 && goals !== (p?.goals ?? "").trim()) {
    patch.goals = goals;
    cambios.push("objetivos");
  }

  const about = String(p?.about ?? "");
  const nuevos = (Array.isArray(r.novedades_historial) ? r.novedades_historial : [])
    .map((x) => String(x ?? "").trim().replace(/^-\s*/, ""))
    .filter((x) => x.length > 8 && !about.includes(x))
    .slice(0, 5);
  if (nuevos.length) {
    const head = "Novedades (las apunta tu entrenador):";
    const lines = nuevos.map((x) => `- ${x}`).join("\n");
    patch.about = about.includes(head) ? `${about.trimEnd()}\n${lines}` : `${about.trimEnd()}\n\n${head}\n${lines}`;
    cambios.push("historial");
  }

  if (!cambios.length) return;
  await kvSet(`profile_backup:${today}`, { goals: p?.goals ?? null, about: p?.about ?? null });
  await db().from("profile").update(patch).eq("id", 1);
  await kvSet("knowledge_updated", { at: new Date().toISOString(), cambios });
}
