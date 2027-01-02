import { NextResponse, after } from "next/server";
import { safeEqual } from "@/lib/auth";
import { env } from "@/lib/env";
import { runAnalyses, syncGarmin } from "@/lib/sync";
import { runScheduledJobs } from "@/lib/jobs";
import { weeklyBackup } from "@/lib/backup";
import { kvGet, kvSet } from "@/lib/db";
import { isOnboarded } from "@/lib/onboarding";
import { keepWrapped } from "@/lib/wrapped/build";
import { runMigrations } from "@/lib/migrations";
import { listAccounts, markSync } from "@/lib/accounts";
import { asUser } from "@/lib/user";
import { userKeys } from "@/lib/keys";
import { localHour } from "@/lib/dates";
import { isOldCopy } from "@/lib/multi/moved";

export const maxDuration = 300;

/** Todo lo de una persona: traer lo nuevo, analizarlo y sus avisos. */
async function forOne(): Promise<{ error: string | null }> {
  await kvSet("cron_seen", new Date().toISOString()).catch(() => null);
  // Hasta que no pase por la bienvenida, solo se traen datos (sin análisis ni avisos)
  const ready = await isOnboarded().catch(() => true);
  const { toAnalyze, errores } = await syncGarmin({ analyze: ready ? "later" : false });
  if (!ready) return { error: errores[0] ?? null };
  await Promise.all([
    runAnalyses(toAnalyze ?? []).catch(() => null),
    runScheduledJobs().catch((e) => { errores.push(`avisos: ${(e as Error).message}`); }),
  ]);
  if (!isOldCopy()) await weeklyBackup().catch((e) => console.error("[copia]", (e as Error).message));
  await keepWrapped().catch((e) => console.error("[tu año]", (e as Error).message));
  return { error: errores[0] ?? null };
}

async function handle(request: Request) {
  if (!safeEqual(request.headers.get("authorization") || "", `Bearer ${env.cronSecret}`)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (isOldCopy()) {
    if (await kvGet("mudanza")) return NextResponse.json({ mudada: true });
    after(() => forOne().catch((e) => console.error("[sync]", (e as Error).message)));
    return NextResponse.json({ ok: true }, { status: 202 });
  }
  // Una persona: se contesta ya y se trabaja en segundo plano, en su propia función
  const who = new URL(request.url).searchParams.get("persona");
  if (who) {
    after(async () => {
      const error = await asUser(who, forOne).then((r) => r.error, (e) => (e as Error).message);
      if (error) console.error("[sync]", who.slice(0, 8), error);
      await markSync(who, error).catch(() => null);
    });
    return NextResponse.json({ ok: true }, { status: 202 });
  }
  // De madrugada basta con una vez por hora: ahorra servidor y nadie lo nota
  const now = new Date();
  if (localHour(now) < 6 && now.getUTCMinutes() >= 20) return NextResponse.json({ descanso: true });
  // El aviso de cada 20 minutos: pone en marcha a cada una por separado. Si una falla, las demás ni se enteran
  const mig = await runMigrations().catch((e) => ({ applied: 0, pending: 0, error: (e as Error).message, canRun: false }));
  if (mig.error) return NextResponse.json({ error: mig.error }, { status: 500 });
  const people = [];
  for (const a of await listAccounts()) {
    if (!a.activa) continue;
    const k = await asUser(a.id, userKeys).catch(() => ({} as Awaited<ReturnType<typeof userKeys>>));
    if (k.garmin || (k.intervals && k.intervals_id)) people.push(a.id); // sin reloj conectado no hay nada que traer
  }
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL, base = host ? `https://${host}` : new URL(request.url).origin;
  const sent = await Promise.allSettled(people.map((id) => fetch(`${base}/api/cron/sync?persona=${id}`, { method: "POST", headers: { Authorization: `Bearer ${env.cronSecret}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); })));
  return NextResponse.json({ personas: people.length, fallos: sent.filter((r) => r.status === "rejected").length });
}

export const GET = handle;
export const POST = handle;
