import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";

// Freno a quien pruebe contraseñas una tras otra. Cada intento se apunta ANTES de comprobarlo: así
// tampoco sirve mandar muchos a la vez.
const WINDOW_MIN = 15, PER_IP = 8, TOTAL = 60;
const PREFIX = "intento:";

export const clientIp = (request: Request) => (request.headers.get("x-forwarded-for") || "").split(",")[0].trim();

/** Apunta un intento y dice si puede seguir. `ok()` lo olvida al acertar. */
export async function tryLogin(ip: string): Promise<{ allowed: boolean; ok: () => Promise<void> }> {
  const now = Date.now(), who = `${PREFIX}${createHash("sha256").update(ip).digest("hex").slice(0, 20)}:`;
  const key = `${who}${now}-${randomBytes(4).toString("hex")}`;
  const since = new Date(now - WINDOW_MIN * 60_000).toISOString();
  const count = async (like: string) => {
    const { count: n, error } = await db().from("kv").select("key", { count: "exact", head: true }).like("key", `${like}%`).gte("updated_at", since);
    if (error || n == null) throw new Error(error?.message ?? "sin recuento");
    return n;
  };
  const over = () => Promise.all([count(who), count(PREFIX)]);
  const before = await over();
  if (before[0] >= PER_IP || before[1] >= TOTAL) return { allowed: false, ok: async () => {} }; // ya está frenado: no se apunta más
  const ins = await db().from("kv").insert({ key, value: 1, updated_at: new Date(now).toISOString() });
  if (ins.error) throw new Error(ins.error.message);
  const [mine, all] = await over();
  await db().from("kv").delete().like("key", `${PREFIX}%`).lt("updated_at", since);
  return { allowed: mine <= PER_IP && all <= TOTAL, ok: async () => { await db().from("kv").delete().like("key", `${who}%`); } };
}
