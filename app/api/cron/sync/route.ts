import { NextResponse, after } from "next/server";
import { safeEqual } from "@/lib/auth";
import { env } from "@/lib/env";
import { runAnalyses, syncGarmin } from "@/lib/sync";
import { runScheduledJobs } from "@/lib/jobs";
import { kvSet } from "@/lib/db";
import { isOnboarded } from "@/lib/onboarding";
import { keepWrapped } from "@/lib/wrapped/build";
import { runMigrations } from "@/lib/migrations";

export const maxDuration = 300;

async function handle(request: Request) {
  const auth = request.headers.get("authorization") || "";
  if (!safeEqual(auth, `Bearer ${env.cronSecret}`)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  await kvSet("cron_seen", new Date().toISOString()).catch(() => null);
  const mig = await runMigrations().catch((e) => ({ applied: 0, pending: 0, error: (e as Error).message, canRun: false }));
  // Hasta que no pase por la bienvenida, solo se traen datos (sin análisis ni avisos)
  const ready = await isOnboarded().catch(() => true);
  const { toAnalyze, ...result } = await syncGarmin({ analyze: ready ? "later" : false });
  if (ready) after(() => runAnalyses(toAnalyze ?? []).catch(() => null));
  if (ready) after(() => keepWrapped().catch((e) => console.error("[tu año]", (e as Error).message)));
  let jobs: string[] = [];
  if (mig.applied) jobs.push(`base de datos actualizada (${mig.applied} cambios)`);
  if (!ready) return NextResponse.json({ ...result, jobs: [...jobs, "esperando bienvenida"] });
  try {
    jobs = [...jobs, ...(await runScheduledJobs())];
  } catch (e) {
    jobs = [`error: ${(e as Error).message}`];
  }
  return NextResponse.json({ ...result, jobs });
}

export const GET = handle;
export const POST = handle;
