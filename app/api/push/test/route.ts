import { NextResponse } from "next/server";
import { sendPush } from "@/lib/push";
export async function POST() {
  const n = await sendPush("RUNiA · Prueba", "Si ves esto, las notificaciones funcionan.", "/");
  return NextResponse.json({ sent: n });
}
