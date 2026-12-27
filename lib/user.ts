import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { after } from "next/server";
import { readSession, SESSION_COOKIE } from "./auth";
import { getAccount, type Account } from "./accounts";
import { isOldCopy } from "./multi/moved";

// Quién es la persona de esta petición: la de su sesión o, en los trabajos automáticos, la que se indique con asUser().
const store = new AsyncLocalStorage<string>();
const ALONE = "00000000-0000-0000-0000-000000000000";

export const asUser = <T>(id: string, fn: () => Promise<T>): Promise<T> => store.run(id, fn);

export class NoSession extends Error { constructor() { super("Tu sesión ha caducado. Vuelve a entrar."); } }

export async function sessionUserId(): Promise<string | null> {
  const { cookies } = await import("next/headers");
  const s = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const good = (a: Account | null) => !!a?.activa && a.sesion === s.sesion;
  // Si no cuadra, puede que lo recordado esté viejo (acaba de cambiar la contraseña): se pregunta de nuevo
  return good(await getAccount(s.id)) || good(await getAccount(s.id, true)) ? s.id : null;
}

export async function currentUserId(): Promise<string> {
  if (isOldCopy()) return ALONE; // su app y su base de datos son solo suyas
  const id = store.getStore() ?? (await sessionUserId());
  if (!id) throw new NoSession();
  return id;
}

export async function currentAccount(): Promise<Account> {
  if (isOldCopy()) return { id: ALONE, email: null, nombre: null, clave_hash: null, rol: "dueno", sesion: 1, activa: true, creada: "", ultima_sync: null, ultimo_error: null };
  const a = await getAccount(await currentUserId());
  if (!a) throw new NoSession();
  return a;
}
export async function requireOwner(): Promise<Account> {
  const a = await currentAccount();
  if (a.rol !== "dueno" || isOldCopy()) throw new Error("No autorizado");
  return a;
}

/** after() que recuerda de quién era la petición. */
export async function later(fn: () => Promise<unknown>): Promise<void> {
  const id = await currentUserId();
  after(() => asUser(id, fn));
}
