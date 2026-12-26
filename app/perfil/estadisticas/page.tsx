import Link from "next/link";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";
import { db, kvGet } from "@/lib/db";
import { wrappedYears } from "@/lib/wrapped/build";
import "@/components/wrapped/wrapped.css";
import { importHistory } from "@/app/actions";
import { localDate, shortDate } from "@/lib/dates";
import { clock, hoursMin, km } from "@/lib/format";
import { BEST_DISTANCES, bestEffort, historySport, type ImportedHistory } from "@/lib/stats";
import { SPORT_LABEL, type Split } from "@/lib/types";
import { sportColor } from "@/components/SportTile";

export const dynamic = "force-dynamic";

type Row = { id: number; local_date: string; sport: string; name: string | null; distance_m: number | null; duration_s: number | null; elevation_gain: number | null; splits: Split[] | null };
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function Totals({ title, rows }: { title: string; rows: Row[] }) {
  const runs = rows.filter((r) => r.sport === "running");
  const dist = runs.reduce((a, r) => a + Number(r.distance_m || 0), 0);
  const time = runs.reduce((a, r) => a + Number(r.duration_s || 0), 0);
  const elev = runs.reduce((a, r) => a + Number(r.elevation_gain || 0), 0);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="label">{title}</span>
      <div className="row" style={{ alignItems: "baseline", gap: 6 }}>
        <span className="num-hero" style={{ color: "var(--accent-ink)" }}>{km(dist, 0)}</span>
        <span className="unit">km corriendo</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        {[[String(runs.length), "salidas"], [hoursMin(time), "tiempo"], [`${Math.round(elev).toLocaleString("es-ES")} m`, "desnivel +"]].map(([v, l]) => (
          <div key={l} className="stack" style={{ gap: 1 }}><b className="num-md">{v}</b><span className="xs muted">{l}</span></div>
        ))}
      </div>
    </div>
  );
}

export default async function Estadisticas() {
  const today = localDate();
  const year = today.slice(0, 4);
  const { data } = await db().from("activities").select("id,local_date,sport,name,distance_m,duration_s,elevation_gain,splits").order("local_date", { ascending: true });
  const appRows = (data || []) as Row[];
  // Historial importado (Strava): solo lo anterior a lo que ya tiene la app, para no contar dos veces
  const hist = await kvGet<ImportedHistory>("history_import").catch(() => null);
  // Importado antes de que el archivo trajera horas y recorridos: se puede volver a subir una vez
  const oldImport = !!hist && !hist.activities.some((a) => a.h != null);
  const recap = await wrappedYears(today).catch(() => []);
  const cutoff = appRows[0]?.local_date ?? "9999-12-31";
  const histRows: Row[] = (hist?.activities || []).filter((a) => a.d < cutoff).map((a, i) => ({ id: -1 - i, local_date: a.d, sport: historySport(a.s, a.n), name: a.n, distance_m: a.m, duration_s: a.t, elevation_gain: a.e, splits: null }));
  const rows = [...histRows, ...appRows];
  const runs = rows.filter((r) => r.sport === "running");
  const since = rows[0]?.local_date;

  // Mejores marcas
  const bests = BEST_DISTANCES.map((d) => {
    let best: { t: number; r: Row } | null = null;
    for (const r of runs) {
      const t = bestEffort(r.splits, d.m);
      if (t != null && (!best || t < best.t)) best = { t, r };
    }
    const h = hist?.bests?.[d.key];
    if (h && (!best || h.t < best.t - 1)) best = { t: h.t, r: { id: -1, local_date: h.d, sport: "running", name: h.n, distance_m: null, duration_s: null, elevation_gain: null, splits: null } };
    return { ...d, best };
  });
  const longest = runs.reduce<Row | null>((a, r) => (!a || Number(r.distance_m) > Number(a.distance_m) ? r : a), null);

  // Km por mes (últimos 12)
  const months: { key: string; label: string; km: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    months.push({ key, label: MONTHS[d.getUTCMonth()], km: runs.filter((r) => r.local_date.startsWith(key)).reduce((a, r) => a + Number(r.distance_m || 0), 0) / 1000 });
  }
  const maxKm = Math.max(1, ...months.map((m) => m.km));

  // Otros deportes este año
  const bySport = new Map<string, { n: number; s: number }>();
  for (const r of rows.filter((x) => x.local_date.startsWith(year) && x.sport !== "running")) {
    const v = bySport.get(r.sport) || { n: 0, s: 0 };
    bySport.set(r.sport, { n: v.n + 1, s: v.s + Number(r.duration_s || 0) });
  }

  return (
    <>
      <main className="screen">
        <header className="between">
          <Link href="/perfil" className="icon-btn" aria-label="Volver"><IconBack /></Link>
        </header>
        <h1 className="h1 display">Mis estadísticas</h1>

        {recap.map((y) => (
          <Link key={y} href={`/tu-ano?a=${y}&de=stats`} className="year-card"><b className="h4">Tu año {y}</b><span className="small" style={{ fontWeight: 700 }}>Ver</span></Link>
        ))}

        <section className="card" style={{ gap: 18 }}>
          <Totals title={`Este año · ${year}`} rows={rows.filter((r) => r.local_date.startsWith(year))} />
          <div style={{ height: 1, background: "var(--border)" }} />
          <Totals title="Desde siempre" rows={rows} />
        </section>

        <section className="stack-md" style={{ marginTop: 10 }}>
          <h2 className="h2 display">Mejores marcas</h2>
          <div className="stack" style={{ gap: 0 }}>
            {bests.map((b, i) => (
              <div key={b.key} className="between" style={{ padding: "12px 0", borderTop: i ? "1px solid var(--border)" : undefined, alignItems: "center", gap: 10 }}>
                <span className="body" style={{ color: "var(--ink)", fontWeight: 700 }}>{b.label}</span>
                {b.best ? (
                  <Link href={b.best.r.id > 0 ? `/actividades/${b.best.r.id}` : "#"} className="stack" style={{ alignItems: "flex-end", gap: 1, color: "var(--ink)", pointerEvents: b.best.r.id > 0 ? undefined : "none" }}>
                    <b className="num-md">{clock(Math.round(b.best.t))}</b>
                    <span className="xs muted">{clock(Math.round(b.best.t / (b.m / 1000)))} /km · {shortDate(b.best.r.local_date)}{b.best.r.id < 0 && b.best.r.name ? ` · ${b.best.r.name}` : ""}</span>
                  </Link>
                ) : (
                  <span className="small muted">—</span>
                )}
              </div>
            ))}
            {longest && (
              <div className="between" style={{ padding: "12px 0", borderTop: "1px solid var(--border)", alignItems: "center" }}>
                <span className="body" style={{ color: "var(--ink)", fontWeight: 700 }}>Salida más larga</span>
                <Link href={longest.id > 0 ? `/actividades/${longest.id}` : "#"} className="stack" style={{ alignItems: "flex-end", gap: 1, color: "var(--ink)", pointerEvents: longest.id > 0 ? undefined : "none" }}>
                  <b className="num-md">{km(longest.distance_m)} km</b>
                  <span className="xs muted">{clock(longest.duration_s)} · {shortDate(longest.local_date)}</span>
                </Link>
              </div>
            )}
          </div>
          <span className="xs muted">Mejor tramo dentro de cualquier salida.</span>
        </section>

        <section className="stack-md" style={{ marginTop: 10 }}>
          <h2 className="h2 display">Kilómetros por mes</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 4, alignItems: "end", height: 130 }}>
            {months.map((m, i) => (
              <div key={m.key} className="stack" style={{ alignItems: "center", gap: 4, justifyContent: "flex-end", height: "100%" }}>
                <span className="micro muted">{m.km ? Math.round(m.km) : ""}</span>
                <span style={{ width: "100%", height: Math.max(3, Math.round((m.km / maxKm) * 90)), borderRadius: 6, background: i === 11 ? "var(--accent)" : "var(--ink)", opacity: i === 11 ? 1 : 0.22 }} />
                <span className="micro" style={{ color: i === 11 ? "var(--ink)" : "var(--muted)", fontWeight: i === 11 ? 800 : 500 }}>{m.label}</span>
              </div>
            ))}
          </div>
        </section>

        {bySport.size > 0 && (
          <section className="stack-md" style={{ marginTop: 10 }}>
            <h2 className="h2 display">Otros deportes · {year}</h2>
            <div className="stack" style={{ gap: 0 }}>
              {[...bySport.entries()].sort((a, b) => b[1].s - a[1].s).map(([k, v], i) => (
                <div key={k} className="between" style={{ padding: "11px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
                  <span className="row" style={{ gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: 5, background: sportColor(k) }} /><b className="body" style={{ color: "var(--ink)" }}>{SPORT_LABEL[k] ?? k.replace(/^c:/, "")}</b></span>
                  <span className="small"><b>{v.n}</b> <span className="muted">sesiones ·</span> <b>{hoursMin(v.s)}</b></span>
                </div>
              ))}
            </div>
          </section>
        )}

        {since && (
          <p className="xs muted" style={{ textAlign: "center", opacity: 0.7 }}>
            Desde el {new Date(since + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })}
          </p>
        )}
        {(!hist || oldImport) && (
          <details open={oldImport} className="xs muted" style={{ textAlign: "center", opacity: 0.7 }}>
            <summary style={{ listStyle: "none", cursor: "pointer" }}>Importar historial de Strava</summary>
            <form action={importHistory} className="row" style={{ gap: 8, marginTop: 10 }}>
              <input name="file" type="file" accept="application/json,.json" className="xs" style={{ flex: 1, minWidth: 0 }} />
              <button type="submit" className="btn secondary" style={{ height: 34, width: "auto", padding: "0 14px", fontSize: 13 }}>Importar</button>
            </form>
          </details>
        )}
      </main>
      <TabBar />
    </>
  );
}
