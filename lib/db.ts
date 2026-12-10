import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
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
