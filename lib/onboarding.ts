import "server-only";
import { db, kvGet, kvSet } from "./db";
import { userKeys } from "./keys";
import { garmin } from "./garmin";
import { generate } from "./ai";
import { intervalsEnabled } from "./intervals";
import { addDays, localDate } from "./dates";
import { runMigrations } from "./migrations";
import { icuActivities, usingIntervals } from "./intervals-source";

interface OnboardingState { done: boolean; at: string }

/** ¿Ha pasado ya por la bienvenida? Las instalaciones que ya tenían datos cuentan como hechas. */
export async function isOnboarded(): Promise<boolean> {
  const st = await kvGet<OnboardingState>("onboarding").catch(() => null);
  if (st) return st.done;
  const { data } = await db().from("profile").select("about").eq("id", 1).maybeSingle();
  if (data?.about && String(data.about).trim().length > 40) {
    await markOnboarded();
    return true;
  }
  return false;
}

export const markOnboarded = () => kvSet("onboarding", { done: true, at: new Date().toISOString() } satisfies OnboardingState);

// ---------- Comprobación de la instalación ----------
export interface Check { key: string; label: string; ok: boolean; optional?: boolean; info: string }

const GARMIN_BAD = "Garmin rechaza la clave: puede estar mal copiada o haber caducado.";

/** Las conexiones de cada persona: su reloj, su IA y el envío al reloj. */
export async function checkKeys(only?: ("garmin" | "ai" | "intervals")[]): Promise<Check[]> {
  const k = await userKeys(), icu = await usingIntervals(), out: Check[] = [], want = (x: "garmin" | "ai" | "intervals") => !only || only.includes(x);
  const today = localDate();
  const label = icu ? "Tu reloj (con Intervals.icu)" : "Garmin";
  const watch = async (): Promise<Check> => {
    if (!icu && !k.garmin) return { key: "garmin", label: "Tu reloj", ok: false, info: "Sin conectar." };
    try {
      if (icu) {
        const n = (await icuActivities(addDays(today, -30), today)).length;
        return { key: "garmin", label, ok: true, info: n ? `Conectado: ${n} actividades en los últimos 30 días.` : "Conectado, pero no hay actividades del último mes. ¿Está enlazado tu reloj en Intervals.icu (Settings → Connections)?" };
      }
      await garmin.searchActivities(addDays(today, -7), today, 1);
      return { key: "garmin", label, ok: true, info: "Conectado." };
    } catch (e) {
      const m = (e as Error).message;
      return { key: "garmin", label, ok: false, info: /40[013]/.test(m) && !icu ? GARMIN_BAD : m };
    }
  };
  const ai = async (): Promise<Check> => {
    if (!k.gemini) return { key: "ai", label: "Entrenador", ok: false, info: "Falta tu clave de Google." };
    try {
      const r = await generate({ system: "Responde solo con la palabra OK.", messages: [{ role: "user", content: "¿Funcionas?" }], maxTokens: 20 });
      return { key: "ai", label: "Entrenador", ok: !!r, info: "Conectado." };
    } catch (e) {
      const m = (e as Error).message;
      return { key: "ai", label: "Entrenador", ok: false, info: /API key|40[013]/i.test(m) ? "Google rechaza la clave: revisa que esté bien copiada." : /429|quota|cupo|límite/i.test(m) ? "La clave funciona, pero hoy se ha agotado el cupo gratis; mañana se renueva." : `No responde: ${m}` };
    }
  };
  const toWatch = async (): Promise<Check> => {
    const base = { key: "intervals", label: "Entrenos al reloj", optional: true };
    if (!(await intervalsEnabled())) return { ...base, ok: false, info: "Sin conectar." };
    try { await icuActivities(addDays(today, -2), today); return { ...base, ok: true, info: "Conectado con Intervals.icu." }; } catch (e) { return { ...base, ok: false, info: (e as Error).message }; }
  };
  out.push(...(await Promise.all([want("garmin") ? watch() : null, want("ai") ? ai() : null, want("intervals") && !icu ? toWatch() : null])).filter((x): x is Check => !!x));
  return out;
}

/** Todo, para el dueño: además de sus conexiones, la base de datos, las actualizaciones y la sincronización automática. */
export async function checkSetup(): Promise<Check[]> {
  const out: Check[] = [];
  try {
    const { error } = await db().from("profile").select("id").limit(1);
    if (error) throw new Error(error.message);
    out.push({ key: "db", label: "Base de datos (Supabase)", ok: true, info: "Conectada y con sus tablas." });
  } catch (e) {
    const m = (e as Error).message;
    out.push({ key: "db", label: "Base de datos (Supabase)", ok: false, info: /does not exist|relation|schema cache/i.test(m) ? "Conecta, pero faltan las tablas: ejecuta supabase/schema.sql en el SQL Editor de Supabase." : `No conecta: ${m}. Revisa SUPABASE_URL y SUPABASE_SECRET_KEY.` });
  }
  out.push(...(await checkKeys()));

  // Actualizaciones de la base de datos
  const mig = await runMigrations().catch((e) => ({ applied: 0, pending: 0, error: (e as Error).message, canRun: false }));
  out.push({ key: "updates", label: "Actualizaciones automáticas", ok: mig.canRun && !mig.error, optional: !mig.pending, info: mig.canRun && !mig.error ? "Activadas: los cambios de las versiones nuevas se aplican solos." : mig.pending ? `Hay ${mig.pending} cambios de base de datos pendientes. Ejecuta supabase/update.sql en el SQL Editor de Supabase.` : "Para activarlas, ejecuta supabase/update.sql en el SQL Editor de Supabase (una sola vez)." });

  // Sincronización automática
  const last = await kvGet<{ at: string }>("last_sync").catch(() => null);
  const cronSeen = await kvGet<string>("cron_seen").catch(() => null);
  const recent = cronSeen && Date.now() - Date.parse(cronSeen) < 2 * 3600_000;
  out.push({ key: "cron", label: "Sincronización automática", ok: !!recent, optional: true, info: recent ? "Funciona (cada 20 minutos)." : last ? "Aún no ha llegado ninguna sincronización automática: revisa el paso de supabase/cron.sql." : "Se activa con supabase/cron.sql (puedes hacerlo después)." });

  return out;
}
