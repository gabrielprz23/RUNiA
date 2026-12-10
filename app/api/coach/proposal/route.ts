import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { applyPlanChanges } from "@/lib/coach/plan-changes";
import type { Proposal } from "@/lib/coach/chat";

/** El atleta elige: la propuesta del entrenador ("alt") o lo que él había pedido ("asked"). */
export async function POST(request: Request) {
  const { id, choice } = (await request.json().catch(() => ({}))) as { id?: number | string; choice?: string };
  if (!id || (choice !== "alt" && choice !== "asked")) return NextResponse.json({ error: "Petición no válida" }, { status: 400 });
  const { data: m } = await db().from("messages").select("id,meta").eq("id", id).maybeSingle();
  const proposal = (m?.meta as { proposal?: Proposal } | null)?.proposal;
  if (!proposal) return NextResponse.json({ error: "No hay propuesta" }, { status: 404 });
  if (proposal.status !== "pending") return NextResponse.json({ ok: true, already: proposal.status });
  const n = await applyPlanChanges(choice === "alt" ? proposal.alt : proposal.asked);
  await db().from("messages").update({ meta: { ...(m!.meta as object), proposal: { ...proposal, status: choice }, plan_changes: n } }).eq("id", id);
  return NextResponse.json({ ok: true, changes: n });
}
