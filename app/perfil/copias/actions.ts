"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { listAccounts } from "@/lib/accounts";
import { makeBackup, restoreBackup } from "@/lib/backup";
import { asUser, requireOwner } from "@/lib/user";

const back = (msg: string, error = false): never => redirect(`/perfil/copias?${error ? "error" : "ok"}=${encodeURIComponent(msg)}`);

/** Copia de todos, ahora. */
export async function backupNow() {
  await requireOwner();
  const failed: string[] = [];
  for (const a of await listAccounts()) await asUser(a.id, () => makeBackup()).catch((e) => failed.push(`${a.nombre ?? a.email}: ${(e as Error).message}`));
  revalidatePath("/perfil/copias");
  back(failed.length ? failed.join(" · ").slice(0, 300) : "Copia hecha y comprobada", failed.length > 0);
}

export async function restore(form: FormData) {
  await requireOwner();
  const id = String(form.get("id")), name = String(form.get("copia")), who = (await listAccounts()).find((a) => a.id === id);
  if (!who) return back("Persona no encontrada", true);
  if (String(form.get("confirmar")).trim().toUpperCase() !== "RECUPERAR") return back("Escribe RECUPERAR para confirmar", true);
  let n = 0, error = "";
  try { n = await asUser(id, () => restoreBackup(name)); } catch (e) { error = (e as Error).message; }
  revalidatePath("/", "layout");
  back(error || `Recuperado: ${n} registros de ${who.nombre ?? who.email}`, !!error);
}
