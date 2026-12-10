import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) throw new Error(`Falta la variable de entorno ${name}`);
  return v.trim();
}

export const env = {
  get appPassword() { return req("APP_PASSWORD"); },
  get authSecret() { return req("AUTH_SECRET"); },
  get supabaseUrl() { return req("SUPABASE_URL"); },
  get supabaseKey() { return req("SUPABASE_SECRET_KEY"); },
  get garminApiKey() { return req("GARMIN_API_KEY"); },
  get cronSecret() { return req("CRON_SECRET"); },
  get aiProvider(): "gemini" | "claude" {
    return (process.env.AI_PROVIDER || "gemini").trim().toLowerCase() === "claude" ? "claude" : "gemini";
  },
  get geminiKey() { return req("GEMINI_API_KEY"); },
  get geminiModel() { return (process.env.GEMINI_MODEL || "gemini-4-hydrogen").trim(); },
  get anthropicKey() { return req("ANTHROPIC_API_KEY"); },
  get anthropicModel() { return (process.env.ANTHROPIC_MODEL || "claude-haiku-5-5").trim(); },
  hasGarmin() { return !!process.env.GARMIN_API_KEY?.trim(); },
};
