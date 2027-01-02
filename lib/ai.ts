import "server-only";
import { env } from "./env";
import { kvGet, kvSet } from "./db";
import { userKeys } from "./keys";

// Precio por millón de tokens (USD) según la página de precios de Claude
const CLAUDE_PRICES: Record<string, { in: number; out: number }> = {
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
};
const monthKey = () => `claude_spend:${new Date().toISOString().slice(0, 7)}`;
export const claudeMonthlyLimit = () => Number(process.env.CLAUDE_MONTHLY_LIMIT_USD || 1);

export async function claudeSpendThisMonth(): Promise<number> {
  return (await kvGet<number>(monthKey())) ?? 0;
}

export interface ChatTurn { role: "user" | "assistant"; content: string }
export interface ImageInput { mimeType: string; base64: string }

interface GenerateOptions {
  system: string;
  messages: ChatTurn[];
  json?: boolean;
  maxTokens?: number;
  images?: ImageInput[]; // se adjuntan al último mensaje del usuario
  media?: ImageInput[]; // audio: solo lo entiende Gemini
  thinking?: "low" | "medium" | "high"; // cuánto "piensa" el modelo antes de responder
  slow?: boolean; // tareas largas (análisis): más tiempo de espera; solo en rutas con maxDuration 300
  budgetMs?: number; // tope de tiempo de la petición entera (para segundas pasadas)
}

/** Un solo punto de entrada: cambiar de Gemini a Claude es cambiar AI_PROVIDER. */
export async function generate(opts: GenerateOptions): Promise<string> {
  const keys = await userKeys();
  if (env.aiProvider === "claude" && keys.anthropic && !opts.media?.length) return claude(opts);
  if (!keys.gemini) throw new Error("Falta tu clave de Gemini (Perfil → Conexiones)");
  try {
    return await gemini(opts);
  } catch (e) {
    // Plan B opcional: si has puesto ANTHROPIC_API_KEY, Claude responde cuando Gemini está caído,
    // pero nunca por encima del tope mensual (1 $ por defecto)
    if (keys.anthropic && !opts.media?.length) {
      const spent = await claudeSpendThisMonth().catch(() => 0);
      if (spent < claudeMonthlyLimit()) return claude(opts);
    }
    throw e;
  }
}

export async function generateJson<T>(opts: Omit<GenerateOptions, "json">): Promise<T> {
  const t0 = Date.now(), text = await generate({ ...opts, json: true });
  try { return parseJson<T>(text); } catch (e) {
    // JSON roto: se le pide otra vez (una), si queda tiempo
    const spent = Date.now() - t0;
    if (spent > (opts.slow ? 120_000 : 40_000)) throw e;
    console.error("[ia] JSON no válido, se repite");
    return parseJson<T>(await generate({ ...opts, json: true, budgetMs: Math.min(opts.budgetMs ?? Infinity, opts.slow ? 110_000 : 45_000) }));
  }
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Si Gemini está saturado, reintenta y, si sigue, prueba con otros modelos gratuitos. */
export function geminiModels(): string[] {
  const fallbacks = (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
  return [env.geminiModel, ...fallbacks.filter((m) => m !== env.geminiModel)];
}

// Memoria de modelos: los que Google ha retirado (404) se saltan 7 días; el último que funcionó va primero
type ModelMemory = { bad: Record<string, string>; good: string | null };
async function readMemory(): Promise<ModelMemory> {
  try { return (await kvGet<ModelMemory>("gemini_models")) ?? { bad: {}, good: null }; } catch { return { bad: {}, good: null }; }
}
async function writeMemory(m: ModelMemory) {
  try { await kvSet("gemini_models", m); } catch { /* sin base de datos (pruebas) */ }
}

async function gemini(opts: GenerateOptions): Promise<string> {
  const started = Date.now();
  const mem = await readMemory();
  const now = Date.now();
  const all = geminiModels().filter((m) => !(mem.bad[m] && Date.parse(mem.bad[m]) > now));
  const [primary, ...rest] = all.length ? all : geminiModels();
  const fallbacks = mem.good && mem.good !== primary && rest.includes(mem.good) ? [mem.good, ...rest.filter((m) => m !== mem.good)] : rest;
  const errors: Error[] = [];

  const attempt = async (model: string, timeout: number, thinking?: GenerateOptions["thinking"]) => {
    try {
      const out = await geminiOnce(thinking ? { ...opts, thinking } : opts, model, timeout);
      if (mem.good !== model) await writeMemory({ ...mem, good: model });
      return out;
    } catch (e) {
      errors.push(e as Error);
      if ((e as { status?: number }).status === 404) {
        mem.bad[model] = new Date(now + 7 * 864e5).toISOString();
        await writeMemory(mem);
      }
      throw e;
    }
  };

  try {
    return await attempt(primary, Math.min(opts.budgetMs ?? Infinity, opts.slow ? 110_000 : opts.thinking && opts.thinking !== "low" ? 30_000 : 18_000));
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status && !RETRYABLE.has(status) && ![400, 404, 408, 422].includes(status)) throw e;
  }
  // Respaldo de uno en uno (gasta menos cupo gratuito que preguntar a todos a la vez)
  for (const m of fallbacks) {
    const left = Math.min(opts.budgetMs ?? Infinity, opts.slow ? 230_000 : 45_000) - (Date.now() - started);
    if (left < 6_000) break;
    try {
      // Los de respaldo piensan poco: responden antes y no se comen el tiempo que queda
      return await attempt(m, Math.min(opts.slow ? 60_000 : opts.thinking && opts.thinking !== "low" ? 20_000 : 14_000, left), "low");
    } catch { /* siguiente */ }
  }
  // Qué ha pasado con cada modelo (en los registros de Vercel y, resumido, en el mensaje)
  const detail = errors.map((e) => {
    const m = e.message.match(/\(([^)]+)\)/)?.[1] ?? "?";
    const st = (e as { status?: number }).status;
    const what = /MAX_TOKENS/.test(e.message) ? "respuesta cortada" : st === 408 ? "sin respuesta" : st === 404 ? "no existe" : st ?? "error";
    return `${m.replace(/^gemini-/, "")}: ${what}`;
  });
  console.error("[gemini] todos los modelos han fallado:", errors.map((e) => e.message.slice(0, 300)));
  throw new Error(`${friendly(pickError(errors))}${detail.length ? ` (${detail.join(" · ")})` : ""}`);
}

/** De todos los errores, el que mejor explica qué pasa (cupo > saturación > lentitud > otros). */
function pickError(errors: Error[]): Error | null {
  const st = (e: Error) => (e as { status?: number }).status ?? 0;
  return errors.find((e) => st(e) === 429) ?? errors.find((e) => st(e) >= 500) ?? errors.find((e) => st(e) === 408) ?? errors[0] ?? null;
}

function friendly(e: Error | null): string {
  const status = (e as { status?: number } | null)?.status;
  if (status === 429) {
    return /PerDay|per day|daily/i.test(e?.message || "")
      ? "Has llegado al límite gratuito diario de Gemini. Se renueva a las 9:00 (hora de España)."
      : "Demasiadas peticiones seguidas a Gemini. Espera un minuto y prueba otra vez.";
  }
  if (status && status >= 500) return "Gemini está saturado ahora mismo. Prueba otra vez en unos minutos.";
  if (status === 408) return "Gemini ha tardado demasiado en responder. Prueba otra vez.";
  if (status === 404) return "Los modelos de Gemini configurados no están disponibles para tu cuenta.";
  return e?.message || "No se ha podido contactar con la IA";
}

async function geminiOnce({ system, messages, json, maxTokens = 4096, images: pics, media, thinking: level }: GenerateOptions, model: string, timeoutMs: number, withThinking = true): Promise<string> {
  const images = [...(pics ?? []), ...(media ?? [])];
  const contents = messages.map((m, i) => {
    const parts: Record<string, unknown>[] = [{ text: m.content }];
    if (images?.length && i === messages.length - 1 && m.role === "user") {
      for (const img of images) parts.push({ inline_data: { mime_type: img.mimeType, data: img.base64 } });
    }
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });
  const thinking = (level || process.env.GEMINI_THINKING || "low").trim();
  const ctrl = new AbortController();
  const key = (await userKeys()).gemini ?? "";
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: {
          temperature: 0.6,
          // En los modelos que "piensan", el pensamiento cuenta dentro del límite: dejamos margen de sobra
          maxOutputTokens: Math.max(maxTokens * 3, 8192),
          ...(json ? { responseMimeType: "application/json" } : {}),
          ...(withThinking && thinking !== "default" ? { thinkingConfig: { thinkingLevel: thinking } } : {}),
        },
      }),
      cache: "no-store",
      signal: ctrl.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw Object.assign(new Error(`Gemini (${model}): sin respuesta en ${Math.round(timeoutMs / 1000)} s`), { status: 408 });
    throw e;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 600);
    // Si el modelo no acepta el ajuste de pensamiento, repetimos sin él
    if (res.status === 400 && withThinking && /thinking/i.test(body)) return geminiOnce({ system, messages, json, maxTokens, images, thinking: level }, model, timeoutMs, false);
    throw Object.assign(new Error(`Gemini ${res.status} (${model}): ${body}`), { status: res.status });
  }
  const data = await res.json();
  const cand = data?.candidates?.[0];
  const parts: { text?: string; thought?: boolean }[] = cand?.content?.parts ?? [];
  const text = parts.filter((p) => !p.thought && p.text).map((p) => p.text).join("").trim();
  if (!text) {
    const reason = cand?.finishReason || data?.promptFeedback?.blockReason || "desconocido";
    throw Object.assign(new Error(`Gemini (${model}) no ha devuelto texto (motivo: ${reason})`), { status: reason === "MAX_TOKENS" ? 503 : 422 });
  }
  return text;
}

/** Prueba rápida de cada modelo, a la vez (para la página de diagnóstico). */
export async function probeGemini(): Promise<{ model: string; pensamiento: boolean; ok: boolean; ms: number; info: string }[]> {
  const tests = geminiModels().flatMap((model) => [true, false].map((withThinking) => ({ model, withThinking })));
  return Promise.all(
    tests.map(async ({ model, withThinking }) => {
      const t = Date.now();
      try {
        const txt = await geminiOnce({ system: "Responde en JSON.", messages: [{ role: "user", content: 'Devuelve {"ok": true}' }], json: true, maxTokens: 200 }, model, 40_000, withThinking);
        return { model, pensamiento: withThinking, ok: true, ms: Date.now() - t, info: txt.slice(0, 40) };
      } catch (e) {
        return { model, pensamiento: withThinking, ok: false, ms: Date.now() - t, info: (e as Error).message.replace(/\s+/g, " ").slice(0, 160) };
      }
    }),
  );
}

async function claude({ system, messages, json, maxTokens = 4096, images }: GenerateOptions): Promise<string> {
  const msgs = messages.map((m, i) => {
    if (images?.length && i === messages.length - 1 && m.role === "user") {
      return {
        role: "user",
        content: [
          ...images.map((img) => ({ type: img.mimeType === "application/pdf" ? "document" : "image", source: { type: "base64", media_type: img.mimeType, data: img.base64 } })),
          { type: "text", text: m.content },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": (await userKeys()).anthropic ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: env.anthropicModel,
      max_tokens: maxTokens,
      system: json ? `${system}\n\nResponde SOLO con JSON válido, sin texto alrededor.` : system,
      messages: msgs,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Claude ${res.status}: ${(await res.text()).slice(0, 400)}`);
  const data = await res.json();
  // Apunta lo gastado este mes
  const price = CLAUDE_PRICES[env.anthropicModel] ?? CLAUDE_PRICES["claude-sonnet-5-5"];
  const cost = ((data?.usage?.input_tokens ?? 0) * price.in + (data?.usage?.output_tokens ?? 0) * price.out) / 1e6;
  if (cost > 0) await kvSet(monthKey(), (await claudeSpendThisMonth().catch(() => 0)) + cost).catch(() => null);
  const text = (data?.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("").trim();
  if (!text) throw new Error("Claude no ha devuelto texto");
  return text;
}

export function parseJson<T>(text: string): T {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  try {
    return JSON.parse(t) as T;
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1)) as T;
    throw new Error("La IA no ha devuelto un JSON válido");
  }
}
