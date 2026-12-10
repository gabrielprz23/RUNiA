import { NextResponse } from "next/server";
import { addSubscription, sendPush } from "@/lib/push";
export async function POST(request: Request) {
  const sub = await request.json().catch(() => null);
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return NextResponse.json({ error: "Suscripción no válida" }, { status: 400 });
  await addSubscription(sub);
  await sendPush("RUNiA", "¡Notificaciones activadas! Te avisaré de tus entrenos y de lo que vea en tus datos.", "/");
  return NextResponse.json({ ok: true });
}
