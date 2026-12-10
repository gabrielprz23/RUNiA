import { NextResponse } from "next/server";
import { checkSetup } from "@/lib/onboarding";

export const maxDuration = 30;

export async function GET() {
  return NextResponse.json({ checks: await checkSetup() }, { headers: { "Cache-Control": "no-store" } });
}
