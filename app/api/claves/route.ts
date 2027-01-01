import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { saveKeys, userKeys, type Keys } from "@/lib/keys";
import { checkKeys } from "@/lib/onboarding";
import { kvSet } from "@/lib/db";
import { findWatch } from "@/lib/watches";
import { myWatch } from "@/lib/watch-brand";
import { isOldCopy } from "@/lib/multi/moved";

export const maxDuration = 60;

const clean = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, "").slice(0, 400);

/** Qué tiene conectado y si funciona. Las claves nunca salen del servidor. */
export async function GET() {
  return NextResponse.json({ checks: await checkKeys(), reloj: (await myWatch()).id }, { headers: { "Cache-Control": "no-store" } });
}

/** Guarda una conexión solo si funciona; si no, se queda lo que había. */
export async function POST(request: Request) {
  if (isOldCopy()) return NextResponse.json({ error: "No disponible" }, { status: 404 });
  const b = await request.json().catch(() => ({}));
  const before = await userKeys();
  let patch: Keys, only: "garmin" | "ai" | "intervals";
  if (b.que === "garmin") { patch = { garmin: clean(b.clave), fuente: "garmin" }; only = "garmin"; if (!patch.garmin) return NextResponse.json({ error: "Pega tu clave" }, { status: 400 }); }
  else if (b.que === "ia") { patch = { gemini: clean(b.clave) }; only = "ai"; if (!patch.gemini) return NextResponse.json({ error: "Pega tu clave" }, { status: 400 }); }
  else if (b.que === "reloj" || b.que === "intervals") {
    const id = clean(b.id).toLowerCase(), key = clean(b.clave);
    if (!/^i?\d+$/.test(id) || !key) return NextResponse.json({ error: "Faltan el Athlete ID (empieza por i) o la API Key" }, { status: 400 });
    patch = { intervals: key, intervals_id: id, ...(b.que === "reloj" ? { fuente: "intervals" } : {}) }; only = b.que === "reloj" ? "garmin" : "intervals";
  } else return NextResponse.json({ error: "Conexión no válida" }, { status: 400 });

  await saveKeys(patch);
  if (patch.garmin) await db().from("kv").delete().eq("key", "garmin_token"); // el pase de la clave anterior
  const [check] = await checkKeys([only]);
  // Sin cupo hoy no es una clave mala
  if (!check?.ok && !/cupo/.test(check?.info ?? "")) {
    await saveKeys(Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof Keys] ?? ""])) as Keys);
    return NextResponse.json({ error: check?.info ?? "No funciona" }, { status: 400 });
  }
  const marca = b.que === "garmin" ? "garmin" : b.que === "reloj" ? findWatch(b.marca)?.id ?? "otra" : null;
  if (marca) await kvSet("reloj", marca);
  return NextResponse.json({ ok: true, checks: await checkKeys() });
}
