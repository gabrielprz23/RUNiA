import "server-only";
import * as webpush from "web-push";
import { kvGet, kvSet } from "./db";

interface Vapid { publicKey: string; privateKey: string }
type Sub = webpush.PushSubscription & { added: string };

/** Las claves de notificaciones se crean solas la primera vez y se guardan en la base de datos. */
export async function getVapid(): Promise<Vapid> {
  const existing = await kvGet<Vapid>("vapid");
  if (existing) return existing;
  const keys = webpush.generateVAPIDKeys();
  await kvSet("vapid", keys);
  return keys;
}

export async function addSubscription(sub: webpush.PushSubscription) {
  const subs = (await kvGet<Sub[]>("push_subs")) ?? [];
  const rest = subs.filter((s) => s.endpoint !== sub.endpoint);
  await kvSet("push_subs", [...rest, { ...sub, added: new Date().toISOString() }]);
}

export async function hasSubscriptions(): Promise<boolean> {
  return ((await kvGet<Sub[]>("push_subs")) ?? []).length > 0;
}

export async function sendPush(title: string, body: string, url = "/"): Promise<number> {
  // El iPhone ya pone «from RUNiA» debajo del título: no repetir el nombre
  title = title.replace(/^RUNiA\s*·\s*/, "").trim() || "Aviso";
  const subs = (await kvGet<Sub[]>("push_subs")) ?? [];
  if (!subs.length) return 0;
  const vapid = await getVapid();
  webpush.setVapidDetails("mailto:runia@example.com", vapid.publicKey, vapid.privateKey);
  const payload = JSON.stringify({ title, body: body.length > 230 ? body.slice(0, 227) + "…" : body, url });
  const alive: Sub[] = [];
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(s, payload, { TTL: 60 * 60 * 6 });
      alive.push(s);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code !== 404 && code !== 410) alive.push(s); // 404/410 = suscripción caducada
    }
  }
  if (alive.length !== subs.length) await kvSet("push_subs", alive);
  return sent;
}

/** Evita mandar la misma notificación dos veces el mismo día. */
export async function onceADay(kind: string, date: string): Promise<boolean> {
  const key = `notified:${kind}:${date}`;
  if (await kvGet(key)) return false;
  await kvSet(key, true);
  return true;
}
