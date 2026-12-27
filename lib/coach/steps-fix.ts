import "server-only";
import { generateJson } from "../ai";
import { checkSteps, stepsLine } from "../steps-check";
import type { Step } from "../intervals-format";

type Session = { sport?: string | null; title?: string | null; details?: string | null; target?: Record<string, unknown> | null };
export interface StepsResult { target: Record<string, unknown> | null; changed: boolean; fixed: string[]; problems: string[]; blocking: string[] }

const check = (s: Session, pasos: unknown) => checkSteps({ title: s.title, details: s.details, pasos, duracion_min: s.target?.duracion_min, distancia_km: s.target?.distancia_km });

/**
 * Deja bien el paso a paso de una sesión de running: primero lo que se arregla solo y, si algo sigue sin cuadrar
 * con lo que dice la sesión, se le pide al entrenador que reescriba SOLO los pasos.
 */
export async function ensureSteps(s: Session, useAi = true): Promise<StepsResult> {
  const target = s.target ?? null, before = target?.pasos;
  if (s.sport !== "running" || !target || !Array.isArray(before) || !before.length) return { target, changed: false, fixed: [], problems: [], blocking: [] };
  let r = check(s, before);
  if (r.problems.length && useAi) {
    const ai = await rewrite(s, r.pasos, r.problems).catch((e) => { console.error("[pasos]", (e as Error).message); return null; });
    if (ai) {
      const again = check(s, ai);
      if (again.pasos.length && (again.blocking.length < r.blocking.length || (again.blocking.length === r.blocking.length && again.problems.length < r.problems.length))) r = { ...again, fixed: [...r.fixed, "pasos reescritos por el entrenador", ...again.fixed] };
    }
  }
  if (!r.pasos.length) return { target, changed: false, fixed: [], problems: r.problems, blocking: r.blocking };
  const changed = r.fixed.length > 0 && JSON.stringify(r.pasos) !== JSON.stringify(before);
  return { target: changed ? { ...target, pasos: r.pasos } : target, changed, fixed: r.fixed, problems: r.problems, blocking: r.blocking };
}

async function rewrite(s: Session, pasos: Step[], problems: string[]): Promise<Step[] | null> {
  const r = await generateJson<{ pasos?: Step[] }>({
    system: "Eres entrenador de running. Conviertes la descripción de una sesión en los pasos exactos que se mandan a un reloj Garmin. No cambias la sesión: solo escribes bien sus pasos.",
    messages: [{
      role: "user",
      content: `SESIÓN: ${s.title}\nDESCRIPCIÓN: ${s.details ?? "(sin descripción)"}\nRITMO: ${String(s.target?.ritmo ?? "(según los pasos)")}\nPASOS ACTUALES: ${JSON.stringify(pasos)}\nQUÉ FALLA: ${problems.join("; ")}\n\nEscribe los pasos bien:\n- Todo lo que se repite va en un paso "repetir" con "veces" y sus "pasos": la parte fuerte y su recuperación, cada una con SU duración o distancia. Nunca un solo paso con el tiempo total del bloque.\n- Las repeticiones no se anidan: 3 bloques de 5 son tres "repetir" seguidos con su recuperación larga en medio.\n- Cada paso con "duracion" ("90 s", "2 min") O "distancia" ("400 m", "2 km"), y "objetivo" con el ritmo en "m:ss-m:ss/km".\n- "tipo": calentamiento, carrera, recuperacion, rodaje, enfriamiento o repetir.\n\nDevuelve SOLO este JSON: { "pasos": [ { "tipo": "calentamiento", "duracion": "20 min", "distancia": null, "objetivo": "6:15-6:35/km" }, { "tipo": "repetir", "veces": 10, "pasos": [ { "tipo": "carrera", "duracion": "1 min", "distancia": null, "objetivo": "4:10-4:20/km" }, { "tipo": "recuperacion", "duracion": "1 min", "distancia": null, "objetivo": "6:30-7:00/km" } ] }, { "tipo": "enfriamiento", "duracion": "10 min", "distancia": null, "objetivo": "6:20-6:45/km" } ] }`,
    }],
    maxTokens: 3000,
  });
  if (Array.isArray(r?.pasos) && r.pasos.length) { console.log("[pasos] reescritos:", s.title, "→", stepsLine(r.pasos)); return r.pasos; }
  return null;
}
