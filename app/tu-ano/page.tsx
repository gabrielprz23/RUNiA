import { redirect } from "next/navigation";
import { later } from "@/lib/user";
import Preparing from "@/components/wrapped/Preparing";
import StoryPlayer from "@/components/wrapped/Story";
import { getProfile } from "@/lib/queries";
import { localDate } from "@/lib/dates";
import { buildWrapped, enoughForWrapped, isStale, wrappedHidden, wrappedRoutes, wrappedSeason, wrappedState } from "@/lib/wrapped/build";
import { coachLine } from "@/lib/wrapped/coach";
import { buildStory } from "@/lib/wrapped/story";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function TuAno({ searchParams }: { searchParams: Promise<{ a?: string; de?: string; ver?: string }> }) {
  const { a, de, ver } = await searchParams, back = de === "stats" ? "/perfil/estadisticas" : "/";
  if (wrappedHidden() && ver !== "1") redirect("/");
  const season = wrappedSeason(), year = /^20\d\d$/.test(a ?? "") ? a! : season ?? localDate().slice(0, 4);
  const state = await wrappedState(year);
  if (!state && year !== season) redirect(back);
  if (!(await enoughForWrapped(year, state))) redirect(back);
  if (!state || state.pending > 0) return <Preparing year={year} back={back} />;
  const [routes, coach, profile] = await Promise.all([wrappedRoutes(year), coachLine(year), getProfile()]);
  // Si ha entrenado desde la última vez, se pone al día en segundo plano
  if (year === season) await later(async () => { if (await isStale(year, state).catch(() => false)) await buildWrapped(year, 200_000).catch(() => null); });
  return <StoryPlayer story={buildStory({ name: (profile.name || "").split(" ")[0] || "corredor", year, acts: state.acts, routes, coach })} back={back} />;
}
