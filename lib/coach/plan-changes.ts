import "server-only";
import { db, kvGet, kvSet } from "../db";
import { addDays, DAY_NAMES, localDate, weekdayIndex, weekStart } from "../dates";
import { syncPlanToIntervals } from "../intervals";
import type { PlannedWorkout } from "../types";
import { getCustomSports, getShoes } from "../kvdata";
import { cleanTipo } from "./workouts";
import { ensureSteps } from "./steps-fix";
import { separateRaceDaysInPlan } from "./race-day";
import { dropDuplicatePlans } from "./dupes";
import { isExtra, partOf } from "../race-day";
import { isHard } from "./plan-check";
import { cleanShoePick } from "../shoe-pick";
import { isKnownSport, RUN_INSIDE } from "../sports";

// Aplica los cambios del plan que decide el entrenador (o que elige el atleta en una propuesta).
// Reglas: mover = la sesión entera cambia de día; quitar = desaparece; un día sin sesiones ya es descanso;
// nada de notas en las sesiones: solo un registro breve de cambios por semana.

export interface PlanChange {
  accion: "mover" | "modificar" | "marcar" | "crear" | "eliminar";
  ref?: string;
  id?: string;
  date?: string;
  slot?: string;
  sport?: string;
  title?: string;
  details?: string | null;
  why?: string | null;
  estado?: string;
  target?: Record<string, unknown> | null;
}

const SLOTS = ["unico", "manana", "tarde"];
const dia = (d: string) => `${DAY_NAMES[weekdayIndex(d)]} ${Number(d.slice(8, 10))}`;
const isDate = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

/** Cambia las referencias [p1], [p2]… por el id real de cada sesión. */
export function resolveRefs(changes: PlanChange[] | null | undefined, refs: Map<string, string>): PlanChange[] {
  return (Array.isArray(changes) ? changes : []).map((c) => {
    const id = c.id ?? (c.ref ? refs.get(String(c.ref).replace(/[[\]]/g, "")) : undefined);
    return { ...c, id };
  });
}

/** Registro breve de cambios por semana (lo que se ve plegado al final del Plan). */
export type PlanLog = { at: string; text: string }[];
export const planLogKey = (date: string) => `plan_log:${weekStart(date)}`;
export const getPlanLog = async (date: string) => (await kvGet<PlanLog>(planLogKey(date))) ?? [];
async function log(date: string, text: string) {
  const list = await getPlanLog(date);
  list.push({ at: new Date().toISOString(), text });
  await kvSet(planLogKey(date), list.slice(-40));
}

/** Quita las sesiones "descanso" de un día al que llega un entreno (un día con entreno no es de descanso). */
async function clearRestOn(date: string, exceptId?: string) {
  const { data } = await db().from("planned_workouts").select("id,sport").eq("date", date);
  for (const r of (data || []) as { id: string; sport: string }[]) {
    if (r.sport === "descanso" && r.id !== exceptId) await db().from("planned_workouts").delete().eq("id", r.id);
  }
}

/** Para saber si un cambio cambia algo (la base de datos devuelve las claves en otro orden). */
const canon = (v: unknown): string => JSON.stringify(v ?? null, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

function cleanTarget(sport: string | undefined, target: Record<string, unknown> | null | undefined) {
  if (sport === "descanso") return null;
  return target ?? undefined;
}

/** Por qué no se puede hacer un cambio. null: se puede. Lo que ya ha hecho es historia, y los días pasados no se planifican. */
function refuse(c: PlanChange, row: PlannedWorkout | null, today: string, valid: (sp?: string) => boolean): string | null {
  const what = row ? `«${row.title}» (${dia(row.date)})` : c.title ? `«${c.title}»` : "una sesión";
  if (!["mover", "modificar", "marcar", "crear", "eliminar"].includes(c.accion)) return `acción desconocida: ${c.accion}`;
  if (c.accion !== "crear" && !row) return `${c.accion}: esa sesión no está en el plan`;
  if (row && (row.status === "done" || row.activity_id) && c.accion !== "marcar") return `${c.accion} ${what}: ya está hecha`;
  if (c.accion === "marcar" && row?.activity_id && c.estado === "skipped") return `marcar ${what} como no hecha: tiene una actividad registrada`;
  if ((c.accion === "mover" || c.accion === "crear") && !isDate(c.date)) return `${c.accion} ${what}: falta la fecha`;
  if (["mover", "crear", "modificar"].includes(c.accion) && isDate(c.date) && c.date! < today && c.date !== row?.date) return `${c.accion} ${what} al ${dia(c.date!)}: ese día ya ha pasado`;
  if (c.accion === "crear" && !c.title) return "crear: falta el título";
  if (c.accion === "crear" && !valid(c.sport) && c.sport !== "descanso") return `crear ${what}: el deporte "${c.sport}" no existe`;
  return null;
}

/** Aplica la lista de cambios. Devuelve cuántos se aplicaron; en `failed` deja los que no se han podido hacer y por qué. */
export async function applyPlanChanges(changes: PlanChange[], failed: string[] = []): Promise<number> {
  const now = new Date().toISOString();
  const [custom, shoes] = await Promise.all([getCustomSports(), getShoes()]);
  const valid = (sp?: string) => !!sp && isKnownSport(sp, custom);
  const today = localDate();
  let n = 0;
  for (const c of changes) {
    try {
      const row = c.id ? ((await db().from("planned_workouts").select("*").eq("id", c.id).maybeSingle()).data as PlannedWorkout | null) : null;

      const no = refuse(c, row, today, valid);
      if (no) { failed.push(no); continue; }

      if (c.accion === "mover" && row && isDate(c.date)) {
        const to = c.date!;
        // Ya está ahí (lo repite de antes): no es un cambio
        if (to === row.date && row.status !== "skipped" && (!c.slot || !SLOTS.includes(c.slot) || c.slot === row.slot)) continue;
        await db().from("planned_workouts").update({
          date: to, slot: c.slot && SLOTS.includes(c.slot) ? c.slot : row.slot,
          status: "planned", activity_id: null, change_note: null, updated_at: now,
        }).eq("id", row.id);
        if (row.sport !== "descanso") await clearRestOn(to, row.id);
        await log(to, `${row.title}: ${dia(row.date)} → ${dia(to)}`);
        n++;
      } else if (c.accion === "modificar" && row) {
        const sport = valid(c.sport) ? c.sport! : row.sport;
        const patch: Record<string, unknown> = { status: "planned", change_note: null, updated_at: now, sport };
        if (c.title) patch.title = c.title;
        if (sport === "descanso") { patch.target = null; patch.details = null; patch.why = null; }
        else {
          if (c.details !== undefined) patch.details = c.details;
          if (c.why !== undefined) patch.why = c.why;
          let t = cleanTarget(sport, c.target);
          if (t) {
            t = cleanTipo(cleanShoePick(t, shoes, sport) ?? t, sport) ?? t;
            // Si no dice zapatilla, se queda la que ya tenía
            const prevShoe = (row.target as { zapatilla?: string } | null)?.zapatilla;
            if (!(t as { zapatilla?: string }).zapatilla && prevShoe && sport === row.sport) t = { ...t, zapatilla: prevShoe };
            if (partOf(row) && sport === row.sport) t = { ...t, parte: partOf(row), ...(row.target?.regla ? { regla: row.target.regla } : {}) };
          }
          if (t !== undefined) patch.target = t;
          else if (sport !== row.sport) patch.target = null; // los datos del tipo anterior ya no valen
          // Que los pasos digan lo mismo que el título y la descripción (aunque solo haya cambiado uno de ellos)
          const next = { sport, title: (patch.title as string | undefined) ?? row.title, details: (patch.details as string | null | undefined) === undefined ? row.details : (patch.details as string | null), target: (patch.target !== undefined ? patch.target : row.target) as Record<string, unknown> | null };
          const chk = await ensureSteps(next);
          if (chk.changed) patch.target = chk.target;
        }
        const to = isDate(c.date) ? c.date! : row.date;
        if (to !== row.date) patch.date = to;
        if (c.slot && SLOTS.includes(c.slot)) patch.slot = c.slot;
        if (Object.entries(patch).every(([k, v]) => k === "updated_at" || canon(v) === canon((row as unknown as Record<string, unknown>)[k]))) continue;
        await db().from("planned_workouts").update(patch).eq("id", row.id);
        if (sport !== "descanso") await clearRestOn(to, row.id);
        const newTitle = (patch.title as string | undefined) ?? row.title;
        await log(to, newTitle !== row.title ? `${dia(row.date)}: ${row.title} → ${newTitle}` : `${dia(to)}: ${row.title} ajustado`);
        n++;
      } else if (c.accion === "marcar" && row && (c.estado === "skipped" || c.estado === "done")) {
        if (c.estado === "skipped" && row.date > today) {
          // Cancelar algo que aún no ha pasado = quitarlo
          await db().from("planned_workouts").delete().eq("id", row.id);
          await log(row.date, `${row.title} (${dia(row.date)}) quitado`);
        } else {
          await db().from("planned_workouts").update({ status: c.estado, change_note: null, updated_at: now }).eq("id", row.id);
        }
        n++;
      } else if (c.accion === "eliminar" && row) {
        await db().from("planned_workouts").delete().eq("id", row.id);
        await log(row.date, `${row.title} (${dia(row.date)}) quitado`);
        n++;
      } else if (c.accion === "crear" && isDate(c.date) && c.title && valid(c.sport)) {
        if (c.sport === "descanso") continue; // un día sin sesiones ya es descanso
        const { data: same } = await db().from("planned_workouts").select("id").eq("date", c.date).eq("sport", c.sport).eq("title", c.title).limit(1);
        if (same?.length) continue; // ya estaba creada
        await clearRestOn(c.date!);
        const made = await ensureSteps({ sport: c.sport, title: c.title, details: c.details, target: cleanTipo(cleanShoePick(c.target, shoes, c.sport) ?? null, c.sport) });
        await db().from("planned_workouts").insert({
          date: c.date, slot: c.slot && SLOTS.includes(c.slot) ? c.slot : "unico", sport: c.sport, title: c.title,
          details: c.details ?? null, why: c.why ?? null, target: made.target, change_note: null,
        });
        await log(c.date!, `${c.title} añadido el ${dia(c.date!)}`);
        n++;
      }
    } catch (e) {
      // un cambio fallido no debe romper el resto
      failed.push(`${c.accion}: ${(e as Error).message}`);
    }
  }
  if (n) await dropDuplicatePlans().catch(() => 0); // dos sesiones del mismo día que han acabado siendo la misma
  if (n) await separateRaceDaysInPlan().catch(() => null); // el calentamiento de una carrera va aparte
  if (n) await syncPlanToIntervals().catch(() => null); // los cambios llegan también al reloj
  return n;
}

/** Sin guardar nada: qué cambios no se podrían hacer y qué choques quedarían en los días tocados. */
export async function previewChanges(changes: PlanChange[]): Promise<{ refused: string[]; clashes: string[] }> {
  const today = localDate(), ids = changes.map((c) => c.id).filter((x): x is string => !!x);
  const [{ data }, own, custom] = await Promise.all([
    db().from("planned_workouts").select("*").gte("date", today).lte("date", addDays(today, 27)),
    ids.length ? db().from("planned_workouts").select("*").in("id", ids) : Promise.resolve({ data: [] }), getCustomSports(),
  ]);
  const byId = new Map(((own.data || []) as PlannedWorkout[]).map((r) => [r.id, r]));
  const refused = changes.flatMap((c) => refuse(c, c.id ? byId.get(c.id) ?? null : null, today, (sp) => !!sp && isKnownSport(sp, custom)) ?? []);
  let rows = ((data || []) as PlannedWorkout[]).map((r) => ({ ...r }));
  const before = new Set(clashes(rows));
  for (const c of changes) {
    const row = rows.find((r) => r.id === c.id);
    if (c.accion === "eliminar" && row) rows = rows.filter((r) => r !== row);
    else if ((c.accion === "mover" || c.accion === "modificar") && row) { if (isDate(c.date)) row.date = c.date!; if (c.sport) row.sport = c.sport; if (c.title) row.title = c.title; if (c.target) row.target = c.target; }
    else if (c.accion === "crear" && isDate(c.date)) { rows.push({ id: `n${rows.length}`, date: c.date!, slot: c.slot ?? "unico", sport: c.sport ?? "", title: c.title ?? "", details: c.details ?? null, why: null, target: c.target ?? null, status: "planned", activity_id: null } as unknown as PlannedWorkout); }
  }
  return { refused, clashes: clashes(rows).filter((x) => !before.has(x)) };
}
function clashes(rows: PlannedWorkout[]): string[] {
  const out: string[] = [], live = rows.filter((r) => r.sport !== "descanso" && r.status !== "skipped" && !isExtra(r));
  for (const d of [...new Set(live.map((r) => r.date))].sort()) {
    const on = live.filter((r) => r.date === d), runs = on.filter((r) => r.sport === "running"), gym = on.find((r) => RUN_INSIDE.has(r.sport));
    if (runs.length > 1 && !runs.some((r) => partOf(r) === "carrera")) out.push(`${dia(d)}: ${runs.length} sesiones de running (${runs.map((r) => r.title).join(" y ")})`);
    if (runs.length && gym) out.push(`${dia(d)}: running (${runs[0].title}) y ${gym.title} el mismo día`);
    const next = live.filter((r) => r.date === addDays(d, 1) && r.sport === "running" && isHard(r));
    if (runs.some(isHard) && next.length) out.push(`${dia(d)} y ${dia(addDays(d, 1))}: calidad de running dos días seguidos`);
  }
  return out;
}
