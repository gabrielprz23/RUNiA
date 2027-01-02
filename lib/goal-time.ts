/** Saca el tiempo (en segundos) del objetivo que escribió: "43:30", "1:42:00", "Bajar de 50 minutos", "sub 1h45", "a 4:20/km". null si no hay tiempo o no es creíble. */
export function goalSeconds(goal: string | null | undefined, meters: number): number | null {
  const s = (goal ?? "").toLowerCase().replace(/[’′]/g, "'").replace(/,/g, ".");
  if (!s.trim()) return null;
  const km = meters / 1000, ok = (t: number) => t / km >= 140 && t / km <= 660;
  const first = (...c: number[]) => c.find(ok) ?? null;
  const pace = s.match(/(\d{1,2})[:'](\d{2})\s*"?\s*(?:min)?\s*(?:\/|por\s+)\s*(?:km|kil)/);
  if (pace) return first((+pace[1] * 60 + +pace[2]) * km);
  let m = s.match(/(\d{1,2}):(\d{2}):(\d{2})/);
  if (m) return first(+m[1] * 3600 + +m[2] * 60 + +m[3]);
  m = s.match(/(\d{1,2})\s*(?:h|horas?)\s*(?:y\s*)?(?:(\d{1,2})|(media))?(?![\d.])/);
  if (m) return first(+m[1] * 3600 + (m[3] ? 1800 : +(m[2] ?? 0) * 60));
  m = s.match(/(\d{1,3})[:'](\d{2})/);
  if (m) return first(+m[1] * 60 + +m[2], +m[1] * 3600 + +m[2] * 60);
  m = s.match(/(\d{2,3})\s*(?:min|')/) ?? s.match(/(?:sub|bajar de|menos de|en)[\s-]*(\d{2,3})(?![\d.]|\s*k)/);
  return m ? first(+m[1] * 60) : null;
}
