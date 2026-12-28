import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { checkAppPassword, hashPassword, verifyPassword } from "./auth";
import { adminDb } from "./db";

export interface Account {
  id: string; email: string | null; nombre: string | null; clave_hash: string | null; rol: "dueno" | "miembro";
  sesion: number; activa: boolean; creada: string; ultima_sync: string | null; ultimo_error: string | null;
}

// La cuenta se consulta en cada petición: se recuerda unos segundos (cerrar una sesión tarda como mucho esto en notarse)
const memo = new Map<string, { at: number; a: Account | null }>();
const FRESH_MS = 20_000;
const forget = (id: string) => memo.delete(id);

export async function getAccount(id: string, fresh = false): Promise<Account | null> {
  const hit = fresh ? undefined : memo.get(id);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.a;
  const { data, error } = await adminDb().from("cuentas").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (memo.size > 200) memo.clear();
  memo.set(id, { at: Date.now(), a: (data as Account) ?? null });
  return (data as Account) ?? null;
}
export async function listAccounts(): Promise<Account[]> {
  const { data, error } = await adminDb().from("cuentas").select("*").order("creada");
  if (error) throw new Error(error.message);
  return (data ?? []) as Account[];
}
export async function getOwner(): Promise<Account | null> {
  const { data, error } = await adminDb().from("cuentas").select("*").eq("rol", "dueno").maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Account) ?? null;
}
export async function markSync(id: string, error: string | null) {
  await adminDb().from("cuentas").update({ ultima_sync: new Date().toISOString(), ultimo_error: error?.slice(0, 300) ?? null }).eq("id", id);
}

export const cleanEmail = (v: unknown) => String(v ?? "").trim().toLowerCase().slice(0, 120);
export class UserError extends Error {}

function checkNew(email: string, password: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new UserError("Ese correo no parece correcto");
  if (password.length < 8) throw new UserError("La contraseña debe tener al menos 8 caracteres");
  // Las que se prueban primero: repetidas, seguidas, las de siempre o el propio correo
  const p = password.toLowerCase(), name = email.split("@")[0];
  if (/^(.)\1+$/.test(p) || "01234567890123456789".includes(p) || /^(password|contrase[ñn]a|qwerty|iloveyou|tequiero)\W?\d{0,4}$/.test(p) || p === email || (name.length > 4 && p.replace(/\d+$/, "") === name)) throw new UserError("Esa contraseña es demasiado fácil de adivinar");
  if (password.length > 200) throw new UserError("La contraseña es demasiado larga");
}

// ---------- Entrar ----------
const WINDOW_MIN = 15, MAX_FAILS = 8;
/** Apunta el intento ANTES de comprobar la contraseña (mandar muchos a la vez tampoco sirve) y corta si ya van demasiados. */
async function attempt(...who: string[]): Promise<{ ok: () => Promise<void> }> {
  const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString(), t = () => adminDb().from("intentos");
  const over = async (max: number) => (await Promise.all(who.map(async (quien) => {
    const { count, error } = await t().select("quien", { count: "exact", head: true }).eq("quien", quien).gte("cuando", since);
    if (error || count == null) throw new Error(error?.message ?? "sin recuento");
    return count > max;
  }))).some(Boolean);
  const stop = new UserError(`Demasiados intentos. Espera ${WINDOW_MIN} minutos.`);
  if (await over(MAX_FAILS - 1)) throw stop;
  const { error } = await t().insert(who.map((quien) => ({ quien })));
  if (error) throw new Error(error.message);
  if (await over(MAX_FAILS)) throw stop;
  if (Math.random() < 0.05) await t().delete().lt("cuando", new Date(Date.now() - 864e5).toISOString());
  return { ok: async () => { await t().delete().in("quien", who); } };
}
const huella = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);

export async function login(emailRaw: unknown, password: string, ip: string): Promise<Account> {
  const email = cleanEmail(emailRaw), tried = await attempt(`correo:${huella(email)}`, `ip:${huella(ip)}`);
  const { data } = await adminDb().from("cuentas").select("*").eq("email", email).maybeSingle();
  const a = data as Account | null;
  if (!(await verifyPassword(password, a?.clave_hash)) || !a) throw new UserError("Correo o contraseña incorrectos");
  await tried.ok();
  if (!a.activa) throw new UserError("Tu acceso está en pausa");
  return a;
}

/** La primera vez, el dueño pone su correo y una contraseña nueva (demostrando que sabe la de siempre). */
export async function activateOwner(current: string, emailRaw: unknown, password: string, ip: string): Promise<Account> {
  const o = await getOwner();
  if (!o || o.clave_hash) throw new UserError("Esta cuenta ya está activada");
  const tried = await attempt(`activar:${huella(ip)}`, "activar");
  if (!checkAppPassword(current)) throw new UserError("Tu contraseña actual no es correcta");
  await tried.ok();
  const email = cleanEmail(emailRaw);
  checkNew(email, password);
  const { data, error } = await adminDb().from("cuentas").update({ email, clave_hash: await hashPassword(password) }).eq("id", o.id).is("clave_hash", null).select("*").maybeSingle();
  if (error || !data) throw new UserError("No se ha podido activar la cuenta");
  forget(o.id);
  return data as Account;
}

export async function changePassword(id: string, current: string, next: string): Promise<Account> {
  const a = await getAccount(id);
  const tried = await attempt(`clave:${id}`);
  if (!a || !(await verifyPassword(current, a.clave_hash))) throw new UserError("Tu contraseña actual no es correcta");
  await tried.ok();
  return setPassword(a, next);
}
async function setPassword(a: Account, next: string): Promise<Account> {
  checkNew(a.email ?? "x@x.xx", next);
  const { data, error } = await adminDb().from("cuentas").update({ clave_hash: await hashPassword(next), sesion: a.sesion + 1 }).eq("id", a.id).select("*").single();
  if (error) throw new Error(error.message);
  forget(a.id);
  return data as Account;
}

export async function setActive(id: string, activa: boolean) {
  const a = await getAccount(id);
  if (!a || a.rol === "dueno") throw new UserError("No se puede");
  const { error } = await adminDb().from("cuentas").update({ activa, sesion: a.sesion + (activa ? 0 : 1) }).eq("id", id);
  if (error) throw new Error(error.message);
  forget(id);
}

// ---------- Invitaciones ----------
export interface Invite { hash: string; tipo: "alta" | "clave"; nota: string | null; cuenta_id: string | null; creada: string; caduca: string; usada: string | null }
const codeHash = (code: string) => createHash("sha256").update(`invitacion:${code}`).digest("hex");
/** Vale tanto el código suelto como el enlace entero pegado. */
export const codeFrom = (text: unknown) => String(text ?? "").trim().match(/([A-Za-z0-9_-]{20,40})\/?$/)?.[1] ?? "";

export async function createInvite(o: { nota?: string | null; cuenta?: string | null }): Promise<string> {
  const code = randomBytes(18).toString("base64url"), days = o.cuenta ? 2 : 14;
  const { error } = await adminDb().from("invitaciones").insert({ hash: codeHash(code), tipo: o.cuenta ? "clave" : "alta", nota: o.nota?.trim().slice(0, 60) || null, cuenta_id: o.cuenta ?? null, caduca: new Date(Date.now() + days * 864e5).toISOString() });
  if (error) throw new Error(error.message);
  return code;
}
export async function pendingInvites(): Promise<Invite[]> {
  const { data } = await adminDb().from("invitaciones").select("*").eq("tipo", "alta").is("usada", null).gt("caduca", new Date().toISOString()).order("creada");
  return (data ?? []) as Invite[];
}
export const cancelInvite = async (hash: string) => { await adminDb().from("invitaciones").delete().eq("hash", hash).is("usada", null); };
export async function findInvite(code: string): Promise<Invite | null> {
  if (!code) return null;
  const { data } = await adminDb().from("invitaciones").select("*").eq("hash", codeHash(code)).is("usada", null).gt("caduca", new Date().toISOString()).maybeSingle();
  return (data as Invite) ?? null;
}

/** Usa la invitación (una sola vez, aunque se pulse dos veces) y crea la cuenta o cambia la contraseña. */
export async function redeemInvite(code: string, emailRaw: unknown, password: string): Promise<Account> {
  const inv = await findInvite(code);
  if (!inv) throw new UserError("Esta invitación ya no vale. Pide otra.");
  const email = cleanEmail(emailRaw);
  if (inv.tipo === "alta") checkNew(email, password); else checkNew("x@x.xx", password);
  const clave_hash = await hashPassword(password);
  const { data: used } = await adminDb().from("invitaciones").update({ usada: new Date().toISOString() }).eq("hash", inv.hash).is("usada", null).select("hash");
  if (!used?.length) throw new UserError("Esta invitación ya se ha usado");
  if (inv.tipo === "clave") {
    const a = inv.cuenta_id ? await getAccount(inv.cuenta_id) : null;
    if (!a) throw new UserError("Esta cuenta ya no existe");
    return setPassword(a, password);
  }
  const { data, error } = await adminDb().from("cuentas").insert({ email, clave_hash, nombre: inv.nota }).select("*").single();
  if (error) {
    await adminDb().from("invitaciones").update({ usada: null }).eq("hash", inv.hash);
    if (error.code === "23505") throw new UserError("Ya hay una cuenta con ese correo");
    throw new Error(error.message);
  }
  await adminDb().from("invitaciones").update({ cuenta_id: data.id }).eq("hash", inv.hash);
  const a = data as Account;
  const { asUser } = await import("./user");
  const { db } = await import("./db");
  await asUser(a.id, async () => { const r = await db().from("profile").upsert({ id: 1, name: a.nombre }, { onConflict: "user_id" }); if (r.error) throw new Error(r.error.message); });
  return a;
}
