import { NextResponse } from "next/server";
import { kvSet } from "@/lib/db";
import { envKeys } from "@/lib/keys";
import { homeUrl, isOldCopy } from "@/lib/multi/moved";
import { fingerprint, MOVE_TABLES, readRows, type MoveTable } from "@/lib/multi/transfer";

export const maxDuration = 120;

async function send(body: unknown) {
  const r = await fetch(`${homeUrl()}/api/importar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `La app nueva responde ${r.status}`);
  return j;
}

/** La copia antigua envía sus datos, de servidor a servidor. Aquí no se borra nada. */
export async function POST(request: Request) {
  if (!isOldCopy()) return NextResponse.json({ error: "No disponible" }, { status: 404 });
  const b = await request.json().catch(() => ({}));
  try {
    if (b.paso === "empezar") return NextResponse.json({ ...(await send({ paso: "cuenta", code: b.code, email: b.email, password: b.password })), tablas: MOVE_TABLES });
    if (b.paso === "tabla") {
      const t = b.tabla as MoveTable, from = Number(b.desde) || 0;
      if (!MOVE_TABLES.includes(t)) throw new Error("Tabla no válida");
      const { rows, next } = await readRows(t, from);
      if (rows.length || from === 0) await send({ paso: "filas", pase: b.pase, tabla: t, filas: rows, primera: from === 0 });
      return NextResponse.json({ filas: rows.length, sigue: next });
    }
    if (b.paso === "terminar") {
      const [here, there] = [await fingerprint(), (await send({ paso: "huella", pase: b.pase })).huella];
      const bad = MOVE_TABLES.filter((t) => here[t].n !== there[t]?.n || here[t].h !== there[t]?.h);
      if (bad.length) throw new Error(`No coincide todo todavía (${bad.join(", ")}). Vuelve a intentarlo: no se ha perdido nada.`);
      await send({ paso: "fin", pase: b.pase, claves: envKeys() });
      await kvSet("mudanza", { at: new Date().toISOString() });
      return NextResponse.json({ ok: true, totales: Object.fromEntries(MOVE_TABLES.map((t) => [t, here[t].n])), destino: homeUrl() });
    }
    return NextResponse.json({ error: "Paso no válido" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
