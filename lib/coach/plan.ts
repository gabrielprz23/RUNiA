import "server-only";
import { getCustomSports, getShoes } from "../kvdata";
import { cleanShoePick } from "../shoe-pick";
import { isKnownSport } from "../sports";
import { syncPlanToIntervals } from "../intervals";
import { db } from "../db";
import { generateJson } from "../ai";
import { COACH_SYSTEM, PLAN_INSTRUCTIONS } from "./prompts";
import { buildContext } from "./context";
import { addDays } from "../dates";

interface PlanResponse {
  resumen_semana: string;
  sesiones: {
    date: string;
    slot: string;
    sport: string;
    title: string;
    details?: string;
    why?: string;
    target?: Record<string, unknown>;
  }[];
}

const SLOTS = new Set(["unico", "manana", "tarde"]);

/** Genera (o regenera) la semana que empieza en weekStart (lunes). Respeta lo ya hecho. */
export async function generateWeek(weekStartDate: string, fromDate?: string): Promise<string> {
  const weekEnd = addDays(weekStartDate, 6);
  const [ctx, custom, shoes] = await Promise.all([buildContext({ focusWeek: weekStartDate }), getCustomSports(), getShoes()]);

  const plan = await generateJson<PlanResponse>({
    system: COACH_SYSTEM,
    messages: [
      {
        role: "user",
        content: `CONTEXTO:\n${ctx.text}\n\nSEMANA A DISEÑAR: del ${weekStartDate} (lunes) al ${weekEnd} (domingo).${fromDate && fromDate > weekStartDate ? ` Acaba de empezar con la app: planifica SOLO desde el ${fromDate} (incluido); los días anteriores no los pongas. Si es su primera semana, empieza prudente y sin sesiones muy exigentes hasta ver cómo responde.` : ""}\n\n${PLAN_INSTRUCTIONS}`,
      },
    ],
    maxTokens: 6000,
    thinking: "medium",
  });

  const sessions = (plan.sesiones || []).filter(
    (s) => s.date >= (fromDate && fromDate > weekStartDate ? fromDate : weekStartDate) && s.date <= weekEnd && s.title && isKnownSport(s.sport, custom),
  );
  if (!sessions.length) throw new Error("El entrenador no ha devuelto sesiones válidas");

  // Borramos solo lo pendiente; lo ya hecho o saltado se queda
  await db().from("planned_workouts").delete().gte("date", weekStartDate).lte("date", weekEnd).eq("status", "planned");
  const { data: kept } = await db().from("planned_workouts").select("date,slot").gte("date", weekStartDate).lte("date", weekEnd);
  const taken = new Set((kept || []).map((k) => `${k.date}|${k.slot}`));

  const rows = sessions
    .map((s) => ({
      date: s.date,
      slot: SLOTS.has(s.slot) ? s.slot : "unico",
      sport: s.sport,
      title: s.title,
      details: s.details ?? null,
      why: s.why ?? null,
      target: cleanShoePick(s.target, shoes, s.sport) ?? null,
      status: "planned",
    }))
    .filter((r) => !taken.has(`${r.date}|${r.slot}`));
  if (rows.length) {
    const { error } = await db().from("planned_workouts").insert(rows);
    if (error) throw new Error(error.message);
  }

  await syncPlanToIntervals().catch(() => null); // al reloj (si Intervals.icu está conectado)

  await db().from("messages").insert({
    role: "coach",
    kind: "plan",
    content: `Semana del ${weekStartDate} lista. ${plan.resumen_semana ?? ""}`.trim(),
    meta: { week: weekStartDate },
  });
  return plan.resumen_semana ?? "";
}
