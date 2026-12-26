import { redirect } from "next/navigation";
import { dayMonth } from "@/lib/dates";
import { wrappedRoutes, wrappedSeason, wrappedState } from "@/lib/wrapped/build";
import { clockText, raceName, raceTime } from "@/lib/wrapped/story";

import type { WAct } from "@/lib/wrapped/types";

export const dynamic = "force-dynamic";
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Comprobación de los datos de Tu año (para revisar; no está enlazada en la app). */
export default async function Datos() {
  const year = wrappedSeason(), s = year ? await wrappedState(year) : null;
  if (!year || !s) return redirect("/");
  const r = await wrappedRoutes(year), runs = s.acts.filter((a) => a.s === "running"), count = (f: (a: WAct) => boolean) => s.acts.filter(f).length;
  const sports = [...new Set(s.acts.map((a) => a.s))].map((k) => `${k} ${count((a) => a.s === k)}`);
  const missing = runs.filter((a) => (a.id ?? 0) > 0 && a.m >= 1500 && !r[a.id!]?.p), errs = [...new Set(missing.map((a) => r[a.id!]?.err ?? (r[a.id!]?.x === 9 ? "sin GPS" : "pendiente")))];
  const row = (l: string, v: string) => <div key={l} className="between small" style={{ alignItems: "baseline", borderTop: "1px solid var(--border)", padding: "7px 0" }}><b>{l}</b><span style={{ textAlign: "right" }}>{v}</span></div>;
  return (
    <main className="screen">
      <h1 className="h2 display">Tu año {year}: datos</h1>
      <section>
        {row("Entrenos", String(s.acts.length))}
        {row("Origen", `app ${count((a) => a.o === "app")} · Garmin ${count((a) => a.o === "garmin")} · historial ${count((a) => a.o === "hist")}`)}
        {row("Deportes", sports.join(" · "))}
        {row("Con hora / FC / calorías", `${count((a) => a.h != null)} / ${count((a) => !!a.hr)} / ${count((a) => !!a.kcal)}`)}
        {row("Carreras a pie con pasos", `${runs.filter((a) => a.steps).length} de ${runs.length}`)}
        {row("Recorridos", `${runs.filter((a) => a.id != null && r[a.id]?.p).length} de ${runs.length}`)}
        {missing.length > 0 && row("Sin recorrido", `${missing.slice(0, 12).map((a) => dayMonth(a.d)).join(", ")}${missing.length > 12 ? "…" : ""} · ${errs.slice(0, 3).join(" · ")}`)}
      </section>
      <section>
        <h2 className="h4">Por mes</h2>
        {MES.map((m, i) => { const l = s.acts.filter((a) => Number(a.d.slice(5, 7)) === i + 1), k = l.filter((a) => a.s === "running"); return row(m, `${l.length} ${l.length === 1 ? "entreno" : "entrenos"} · ${k.length} ${k.length === 1 ? "salida" : "salidas"} · ${Math.round(k.reduce((x, a) => x + a.m, 0) / 1000)} km`); })}
      </section>
      <section>
        <h2 className="h4">Carreras con dorsal</h2>
        {s.acts.filter((a) => a.race).map((a) => { const t = raceTime(a); return row(`${dayMonth(a.d)} · ${raceName(a.race!)}`, `${t.km} km · ${clockText(t.t)}`); })}
      </section>
    </main>
  );
}
