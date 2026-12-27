import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";
import { currentUserId } from "./user";
import { isOldCopy } from "./multi/moved";

let mine: SupabaseClient | null = null;
let admin: SupabaseClient | null = null;
const auth = { persistSession: false, autoRefreshToken: false };

/**
 * Los datos de la persona que está usando la app. En cada petición se dice quién es (cabecera x-runia-user)
 * y la base de datos solo enseña y deja tocar lo suyo (lib/multi/schema.ts).
 */
export function db(): SupabaseClient {
  if (!mine) {
    mine = createClient(env.supabaseUrl, env.supabaseKey, {
      auth,
      global: {
        fetch: async (input, init) => {
          if (isOldCopy()) return fetch(input, init); // su base de datos es solo suya
          const headers = new Headers(init?.headers);
          headers.set("x-runia-user", await currentUserId());
          return fetch(input, { ...init, headers });
        },
      },
    });
  }
  return mine;
}

/** Sin persona: solo para cuentas, invitaciones y cambios de la base de datos. No ve los datos de nadie. */
export function adminDb(): SupabaseClient {
  // Con "signal", Next no reutiliza la respuesta de una consulta igual hecha antes en la misma página
  if (!admin) admin = createClient(env.supabaseUrl, env.supabaseKey, { auth, global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? new AbortController().signal }) } });
  return admin;
}

export async function kvGet<T>(key: string): Promise<T | null> {
  const { data } = await db().from("kv").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? null;
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  const { error } = await db()
    .from("kv")
    .upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(`kv ${key}: ${error.message}`);
}
