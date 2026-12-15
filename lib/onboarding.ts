import "server-only";
import { db, kvGet, kvSet } from "./db";
import { env } from "./env";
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

const has = (name: string) => !!process.env[name]?.trim();

export async function checkSetup(opts: { ai?: boolean } = {}): Promise<Check[]> {
  const out: Check[] = [];

  const icu = usingIntervals();
  const missing = ["APP_PASSWORD", "AUTH_SECRET", "CRON_SECRET", "SUPABASE_URL", "SUPABASE_SECRET_KEY", ...(icu ? ["INTERVALS_API_KEY", "INTERVALS_ATHLETE_ID"] : ["GARMIN_API_KEY"]), "GEMINI_API_KEY"].filter((n) => !has(n));
  out.push({ key: "env", label: "Variables de Vercel", ok: !missing.length, info: missing.length ? `Faltan: ${missing.join(", ")}. Añádelas en Vercel → Settings → Environment Variables y vuelve a publicar (Redeploy).` : "Están todas." });

  // Base de datos
  try {
    const { error } = await db().from("profile").select("id").limit(1);
    if (error) throw new Error(error.message);
    const { error: e2 } = await db().from("kv").select("key").limit(1);
    if (e2) throw new Error(e2.message);
    out.push({ key: "db", label: "Base de datos (Supabase)", ok: true, info: "Conectada y con sus tablas." });
  } catch (e) {
    const m = (e as Error).message;
    out.push({ key: "db", label: "Base de datos (Supabase)", ok: false, info: /does not exist|relation|schema cache/i.test(m) ? "Conecta, pero faltan las tablas: ejecuta supabase/schema.sql en el SQL Editor de Supabase." : `No conecta: ${m}. Revisa SUPABASE_URL y SUPABASE_SECRET_KEY.` });
  }

  // Reloj: Garmin directo, o cualquier otro a través de Intervals.icu
  if (icu) {
    try {
      const today = localDate();
      const n = (await icuActivities(addDays(today, -30), today)).length;
      out.push({ key: "garmin", label: "Tu reloj (vía Intervals.icu)", ok: true, info: n ? `Conectado: ${n} actividades en los últimos 30 días.` : "Conectado, pero no hay actividades del último mes. ¿Está enlazado tu reloj en Intervals.icu (Settings → Connections)?" });
    } catch (e) {
      out.push({ key: "garmin", label: "Tu reloj (vía Intervals.icu)", ok: false, info: (e as Error).message });
    }
  } else if (env.hasGarmin()) {
    try {
      const today = localDate();
      await garmin.searchActivities(addDays(today, -7), today, 1);
      out.push({ key: "garmin", label: "Garmin", ok: true, info: "Conectado: la app puede leer tus entrenos." });
    } catch (e) {
      const m = (e as Error).message;
      out.push({ key: "garmin", label: "Garmin", ok: false, info: /40[13]/.test(m) ? "Garmin rechaza la clave: revisa GARMIN_API_KEY (¿caducada o mal copiada?)." : `No responde: ${m}` });
    }
  } else {
    out.push({ key: "garmin", label: "Garmin", ok: false, info: "Falta GARMIN_API_KEY." });
  }

  // IA
  if (opts.ai !== false && has("GEMINI_API_KEY")) {
    try {
      const r = await generate({ system: "Responde solo con la palabra OK.", messages: [{ role: "user", content: "¿Funcionas?" }], maxTokens: 20 });
      out.push({ key: "ai", label: "Entrenador (IA)", ok: !!r, info: "Responde correctamente." });
    } catch (e) {
      const m = (e as Error).message;
      out.push({ key: "ai", label: "Entrenador (IA)", ok: false, info: /API key|40[013]/i.test(m) ? "Google rechaza la clave: revisa GEMINI_API_KEY." : /429|quota|cupo/i.test(m) ? "La clave funciona pero hoy se ha agotado el cupo gratis; prueba mañana." : `No responde: ${m}` });
    }
  } else if (!has("GEMINI_API_KEY")) {
    out.push({ key: "ai", label: "Entrenador (IA)", ok: false, info: "Falta GEMINI_API_KEY." });
  }

  // Actualizaciones de la base de datos
  const mig = await runMigrations().catch((e) => ({ applied: 0, pending: 0, error: (e as Error).message, canRun: false }));
  out.push({ key: "updates", label: "Actualizaciones automáticas", ok: mig.canRun && !mig.error, optional: !mig.pending, info: mig.canRun && !mig.error ? "Activadas: los cambios de las versiones nuevas se aplican solos." : mig.pending ? `Hay ${mig.pending} cambios de base de datos pendientes. Ejecuta supabase/update.sql en el SQL Editor de Supabase.` : "Para activarlas, ejecuta supabase/update.sql en el SQL Editor de Supabase (una sola vez)." });

  // Sincronización automática
  const last = await kvGet<{ at: string }>("last_sync").catch(() => null);
  const cronSeen = await kvGet<string>("cron_seen").catch(() => null);
  const recent = cronSeen && Date.now() - Date.parse(cronSeen) < 2 * 3600_000;
  out.push({ key: "cron", label: "Sincronización automática", ok: !!recent, optional: true, info: recent ? "Funciona (cada 20 minutos)." : last ? "Aún no ha llegado ninguna sincronización automática: revisa el paso de supabase/cron.sql." : "Se activa con supabase/cron.sql (puedes hacerlo después)." });

  // Opcionales
  out.push({ key: "intervals", label: "Entrenos al reloj (Intervals.icu)", ok: intervalsEnabled(), optional: true, info: intervalsEnabled() ? "Conectado." : "Opcional: añade INTERVALS_API_KEY e INTERVALS_ATHLETE_ID para mandar los entrenos al reloj." });
  return out;
}
