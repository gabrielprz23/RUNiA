import { NextResponse } from "next/server";
import { later } from "@/lib/user";
import { runAnalyses, syncGarmin } from "@/lib/sync";

// El análisis va en segundo plano y puede tardar: hasta 5 min (máximo del plan gratuito)
export const maxDuration = 300;

export async function POST() {
  try {
    const { toAnalyze, ...result } = await syncGarmin({ analyze: "later" });
    await later(() => runAnalyses(toAnalyze ?? []).catch(() => null));
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
