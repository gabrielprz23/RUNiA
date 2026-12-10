import { NextResponse } from "next/server";
import { syncGarmin } from "@/lib/sync";

export const maxDuration = 60;

export async function POST() {
  try {
    const result = await syncGarmin();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
