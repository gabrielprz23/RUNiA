// Estructura de la pizarra: partes (EMOM 6', For Time…) → apartados a), b)… → ejercicios
export interface BoardLine { ejercicio: string; cantidad: string; unidad: string; peso: string | null }
export interface BoardGroup { lineas: BoardLine[] }
export interface BoardPart { nombre: string; grupos: BoardGroup[] }

export const UNITS = ["m", "km", "cal", "reps", "seg", "min"] as const;

export const letter = (i: number) => String.fromCharCode(97 + (i % 26));

interface LegacyBoard {
  partes?: BoardPart[] | null;
  formato?: string | null;
  bloques?: { nombre: string; detalle: string; peso?: string | null }[] | null;
}

/** Convierte cualquier pizarra (también las antiguas, de una sola lista) a partes/apartados/ejercicios. */
export function normalizeParts(b: LegacyBoard | null | undefined): BoardPart[] {
  if (!b) return [];
  if (Array.isArray(b.partes) && b.partes.length) return b.partes;
  const bloques = b.bloques ?? [];
  if (!bloques.length) return [];
  return [{
    nombre: b.formato || "",
    grupos: bloques.map((x) => ({ lineas: [{ ejercicio: x.nombre, cantidad: x.detalle ?? "", unidad: "", peso: x.peso ?? null }] })),
  }];
}

export function fmtPeso(p: string | null | undefined): string {
  const v = (p ?? "").trim();
  if (!v) return "";
  return /kg|lb/i.test(v) ? v : `${v} kg`;
}

export function lineText(l: BoardLine): string {
  const qty = [l.cantidad, l.unidad].filter(Boolean).join(" ");
  return [l.ejercicio, qty, fmtPeso(l.peso)].filter(Boolean).join(" · ");
}

/** Texto limpio para copiar o para el entrenador. */
export function boardToText(parts: BoardPart[], notas?: string | null): string {
  const out: string[] = [];
  parts.forEach((p, pi) => {
    if (pi) out.push("");
    if (p.nombre) out.push(p.nombre);
    p.grupos.forEach((g, gi) => {
      g.lineas.forEach((l, li) => {
        const prefix = p.grupos.length > 1 || g.lineas.length > 1 ? (li === 0 ? `${letter(gi)}) ` : "   ") : "- ";
        out.push(prefix + lineText(l));
      });
    });
  });
  if (notas) out.push("", `Notas: ${notas}`);
  return out.join("\n");
}

/** Metros de carrera que suma la pizarra (líneas de carrera en m o km). */
export function runMeters(parts: BoardPart[]): number | null {
  let m = 0;
  for (const p of parts) for (const g of p.grupos) for (const l of g.lineas) {
    if (!/carrera|correr|\brun\b|running/i.test(l.ejercicio)) continue;
    const n = Number(String(l.cantidad).replace(",", ".").replace(/[^\d.]/g, ""));
    if (!Number.isFinite(n) || n <= 0) continue;
    m += l.unidad === "km" ? n * 1000 : l.unidad === "m" || !l.unidad ? n : 0;
  }
  return m > 0 ? Math.round(m) : null;
}

/** Limpia lo que llega del editor o de la IA. */
export function sanitizeParts(input: unknown): BoardPart[] {
  const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const parts = Array.isArray(input) ? input : [];
  return parts.slice(0, 8).map((p) => ({
    nombre: str((p as BoardPart)?.nombre, 60),
    grupos: (Array.isArray((p as BoardPart)?.grupos) ? (p as BoardPart).grupos : []).slice(0, 15).map((g) => ({
      lineas: (Array.isArray(g?.lineas) ? g.lineas : []).slice(0, 10).map((l) => ({
        ejercicio: str(l?.ejercicio, 60),
        cantidad: str(l?.cantidad, 20),
        unidad: (UNITS as readonly string[]).includes(String(l?.unidad)) ? String(l?.unidad) : "",
        peso: str(l?.peso, 20) || null,
      })).filter((l) => l.ejercicio || l.cantidad),
    })).filter((g) => g.lineas.length),
  })).filter((p) => p.grupos.length);
}
