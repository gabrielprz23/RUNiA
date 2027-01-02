import { NextResponse } from "next/server";
import { makePass, readPass } from "@/lib/auth";
import { codeFrom, login, redeemInvite, UserError, type Account } from "@/lib/accounts";
import { asUser } from "@/lib/user";
import { kvGet, kvSet } from "@/lib/db";
import { saveKeys, KEY_NAMES, type Keys } from "@/lib/keys";
import { isOldCopy } from "@/lib/multi/moved";
import { fingerprint, MOVE_TABLES, writeRows, type MoveTable } from "@/lib/multi/transfer";

export const maxDuration = 120;

/** La app común recibe los datos de una copia antigua. Solo sirve con un pase corto, y solo escribe en la cuenta de ese pase. */
export async function POST(request: Request) {
  if (isOldCopy()) return NextResponse.json({ error: "No disponible" }, { status: 404 });
  const b = await request.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Petición no válida" }, { status: 400 });
  try {
    if (b.paso === "cuenta") {
      // Si se cortó a medias, la cuenta ya existe: se sigue con la misma
      const ip = `mudanza:${(request.headers.get("x-forwarded-for") || "").split(",")[0].trim()}`, password = String(b.password || "");
      let a: Account | null = null;
      try { a = await redeemInvite(codeFrom(b.code), b.email, password); } catch (e) {
        if (!(e instanceof UserError)) throw e;
        a = await login(b.email, password, ip).catch(() => null);
        if (!a) throw e;
      }
      if (a.rol === "dueno") throw new UserError("Esta cuenta no necesita traer datos");
      if (await asUser(a.id, () => kvGet("importado"))) throw new UserError("Esta cuenta ya tiene sus datos");
      return NextResponse.json({ pase: makePass("importar", a.id, 60) });
    }
    const id = readPass("importar", b.pase);
    if (!id) return NextResponse.json({ error: "El pase ha caducado. Empieza otra vez: sigue donde se quedó." }, { status: 401 });
    return await asUser(id, async () => {
      if (await kvGet("importado")) throw new UserError("Esta cuenta ya tiene sus datos");
      if (b.paso === "filas") {
        if (!MOVE_TABLES.includes(b.tabla) || !Array.isArray(b.filas)) throw new UserError("Tabla no válida");
        await writeRows(b.tabla as MoveTable, b.filas, b.primera === true);
        return NextResponse.json({ ok: true });
      }
      if (b.paso === "huella") return NextResponse.json({ huella: await fingerprint() });
      if (b.paso === "fin") {
        const k = b.claves && typeof b.claves === "object" ? b.claves : {};
        await saveKeys(Object.fromEntries(KEY_NAMES.filter((n) => typeof k[n] === "string" && k[n].length < 500).map((n) => [n, k[n]])) as Keys);
        await kvSet("importado", { at: new Date().toISOString() });
        return NextResponse.json({ ok: true });
      }
      throw new UserError("Paso no válido");
    });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[importar]", (e as Error).message);
    return NextResponse.json({ error: `No se ha podido guardar: ${(e as Error).message}` }, { status: 500 });
  }
}
