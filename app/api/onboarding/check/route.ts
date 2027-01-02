import { NextResponse } from "next/server";
import { checkKeys } from "@/lib/onboarding";

export const maxDuration = 30;

export async function GET() {
  return NextResponse.json({ checks: await checkKeys() }, { headers: { "Cache-Control": "no-store" } });
}
