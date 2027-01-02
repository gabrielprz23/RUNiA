import { NextResponse } from "next/server";
import { addSubscription, isPushService, sendPush } from "@/lib/push";
export async function POST(request: Request) {
  const sub = await request.json().catch(() => null);
  if (!isPushService(sub?.endpoint) || typeof sub?.keys?.p256dh !== "string" || typeof sub?.keys?.auth !== "string") return NextResponse.json({ error: "Suscripción no válida" }, { status: 400 });
  await addSubscription({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  await sendPush("Notificaciones activadas", "Te avisaré de tus entrenos y de lo que vea en tus datos.", "/");
  return NextResponse.json({ ok: true });
}
