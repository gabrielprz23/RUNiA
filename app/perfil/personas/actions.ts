"use server";
import { revalidatePath } from "next/cache";
import { cancelInvite, createInvite, setActive } from "@/lib/accounts";
import { requireOwner } from "@/lib/user";

export async function invite(nota: string): Promise<string> { await requireOwner(); const c = await createInvite({ nota: String(nota) }); revalidatePath("/perfil/personas"); return `/invitacion/${c}`; }
export async function resetLink(cuenta: string): Promise<string> { await requireOwner(); return `/invitacion/${await createInvite({ cuenta: String(cuenta) })}`; }
export async function removeInvite(f: FormData) { await requireOwner(); await cancelInvite(String(f.get("hash"))); revalidatePath("/perfil/personas"); }
export async function toggleActive(f: FormData) { await requireOwner(); await setActive(String(f.get("id")), f.get("activa") === "1"); revalidatePath("/perfil/personas"); }
