import { redirect } from "next/navigation";
import Onboarding from "@/components/Onboarding";
import { isOnboarded } from "@/lib/onboarding";
import { getCustomSports, getWeekTemplate } from "@/lib/kvdata";
import { sportCatalog } from "@/lib/sports";

export const dynamic = "force-dynamic";

export default async function Bienvenida({ searchParams }: { searchParams: Promise<{ otra?: string }> }) {
  const { otra } = await searchParams;
  if (!otra && (await isOnboarded())) redirect("/");
  const [tpl, custom] = await Promise.all([getWeekTemplate(), getCustomSports()]);
  return <Onboarding initialWeek={tpl} sports={sportCatalog(custom)} />;
}
