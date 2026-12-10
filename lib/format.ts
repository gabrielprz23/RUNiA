export function km(m?: number | null, digits = 1): string {
  if (m == null) return "—";
  return (Number(m) / 1000).toLocaleString("es-ES", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function duration(s?: number | null): string {
  if (s == null) return "—";
  const t = Math.round(Number(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export function clock(s?: number | null): string {
  if (s == null) return "—";
  const t = Math.round(Number(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** m/s → "5:32 /km" */
export function pace(speed?: number | null): string {
  if (!speed || Number(speed) <= 0) return "—";
  const secPerKm = 1000 / Number(speed);
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;
}

export function hoursMin(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}
