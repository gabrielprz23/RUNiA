import Link from "next/link";
import HelpLink from "./HelpLink";
import type { Readiness } from "@/lib/readiness";
import type { Checkin } from "@/lib/readiness";
import CheckinCard from "./CheckinCard";

const TITLE = { verde: "Recuperado", ambar: "Recuperación parcial", rojo: "Recuperación baja", sin_datos: "Estado de hoy" } as const;

const LEVELS = ["rojo", "ambar", "verde"] as const;
const LEVEL_COLOR = { rojo: "var(--danger)", ambar: "#D99A06", verde: "var(--ok)", sin_datos: "var(--rest)" } as const;

const partColor = (p: number) => (p >= 70 ? "var(--ok)" : p >= 45 ? "#D99A06" : "var(--danger)");

/** Anillo con la nota 0-100, del color del semáforo. Sin nota, el semáforo en tres arcos. */
function Ring({ level, nota, size = 88 }: { level: Readiness["level"]; nota: number | null; size?: number }) {
  const r = size * 0.39, c = 2 * Math.PI * r, sw = size * 0.1, h = size / 2;
  if (nota == null) {
    const seg = c / 3, gap = 6;
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ flex: "none" }}>
        {LEVELS.map((l, i) => (
          <circle key={l} cx={h} cy={h} r={r} fill="none" strokeWidth={sw} strokeLinecap="round"
            stroke={l === level ? LEVEL_COLOR[l] : "var(--track)"}
            strokeDasharray={`${seg - gap} ${c - seg + gap}`} strokeDashoffset={-i * seg} transform={`rotate(150 ${h} ${h})`} />
        ))}
      </svg>
    );
  }
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }} role="img" aria-label={`Nota de recuperación: ${nota} de 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={h} cy={h} r={r} fill="none" stroke="var(--track)" strokeWidth={sw} />
        <circle cx={h} cy={h} r={r} fill="none" stroke={LEVEL_COLOR[level]} strokeWidth={sw} strokeLinecap="round"
          strokeDasharray={`${(nota / 100) * c} ${c}`} transform={`rotate(-90 ${h} ${h})`} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span className={size >= 120 ? "num-hero" : "num-lg"}>{nota}</span>
        {size >= 120 && <span className="xs muted">de 100</span>}
      </div>
    </div>
  );
}

/** Tarjeta completa (pantalla de Recuperación). */
export default function ReadinessCard({ r, checkin }: { r: Readiness; checkin: Checkin | null }) {
  const m = r.metrics;
  const part = (l: string) => r.notaParts.find((p) => p.label === l)?.value;
  const tiles: { v: string; u: string; l: string; s?: string; p?: number }[] = [];
  if (m.hrv != null) tiles.push({ v: String(m.hrv), u: "ms", l: "VFC", p: part("VFC"), s: m.hrvBase ? `media ~${Math.round(m.hrvBase)}` : undefined });
  if (m.sleepH != null) tiles.push({ v: m.sleepH.toString().replace(".", ","), u: "h", l: "Sueño", p: part("Sueño"), s: m.sleepScore ? `nota ${m.sleepScore}` : undefined });
  if (m.rhr != null) tiles.push({ v: String(m.rhr), u: "ppm", l: "FC reposo", p: part("FC en reposo"), s: m.rhrBase ? `${m.rhr - Math.round(m.rhrBase) > 0 ? "+" : ""}${m.rhr - Math.round(m.rhrBase)} vs media` : undefined });
  if (m.bb != null) tiles.push({ v: String(m.bb), u: "", l: "Body Battery", s: "máx. del día", p: part("Body Battery") });
  return (
    <section className="stack-md" style={{ gap: 12 }}>
      <div className="row" style={{ gap: 16 }}>
        <Ring level={r.level} nota={r.nota} size={140} />
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <span className="row" style={{ gap: 6 }}>
            <span className={`light ${r.level}`} aria-hidden="true" />
            <b className="h4">{TITLE[r.level]}</b>
          </span>
          <span className="small" style={{ lineHeight: 1.4, color: "var(--body)" }}>{r.summary}</span>
        </div>
      </div>
      {tiles.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`, gap: 8 }}>
          {tiles.map((t) => (
            <div key={t.l} className="stack" style={{ gap: 1 }}>
              <span className="num-md">
                {t.v}{t.u && <span className="unit"> {t.u}</span>}
              </span>
              <span className="xs" style={{ fontWeight: 600 }}>{t.l}</span>
              {t.s && <span className="xs muted">{t.s}</span>}
              {t.p != null && (
                <span className="row" style={{ gap: 6, marginTop: "auto", paddingTop: 4 }} aria-label={`Puntúa ${t.p} de 100`}>
                  <span style={{ flex: 1, height: 4, borderRadius: 2, background: "var(--track)" }}>
                    <span style={{ display: "block", width: `${t.p}%`, height: 4, borderRadius: 2, background: partColor(t.p) }} />
                  </span>
                  <b className="micro" style={{ fontVariantNumeric: "tabular-nums" }}>{t.p}</b>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="stack" style={{ gap: 4, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
        <div className="between">
          <span className="label">Qué hacer hoy</span>
          {r.nota != null && (
            <HelpLink href="/recuperacion/nota" label="Cómo se calcula la nota" />
          )}
        </div>
        <p className="body" style={{ color: "var(--ink)" }}>{r.advice}</p>
      </div>
      {checkin ? (
        <span className="xs muted">Hoy dices: piernas {checkin.piernas}/5 · ánimo {checkin.animo}/5</span>
      ) : (
        <CheckinCard />
      )}
    </section>
  );
}

/** Resumen para la pantalla de Hoy: la nota y una barra por indicador. El detalle está en Recuperación. */
export function ReadinessSummary({ r }: { r: Readiness }) {
  const m = r.metrics;
  const part = (l: string) => r.notaParts.find((p) => p.label === l)?.value ?? null;
  const rows = [
    { l: "VFC", v: m.hrv != null ? `${m.hrv} ms` : null, p: part("VFC") },
    { l: "Sueño", v: m.sleepH != null ? `${m.sleepH.toString().replace(".", ",")} h` : null, p: part("Sueño") },
    { l: "FC reposo", v: m.rhr != null ? `${m.rhr} ppm` : null, p: part("FC en reposo") },
    { l: "Body Battery", v: m.bb != null ? String(m.bb) : null, p: part("Body Battery") },
  ].filter((x) => x.v != null);
  return (
    <section className="stack-md" style={{ gap: 12, marginTop: 10 }}>
      <div className="between" style={{ alignItems: "baseline" }}>
        <h2 className="h2 display">Recuperación</h2>
        <Link href="/recuperacion" className="small" style={{ fontWeight: 700 }}>Ver más</Link>
      </div>
      <Link href="/recuperacion" className="row" style={{ gap: 20, color: "var(--ink)" }}>
        <div className="stack" style={{ gap: 6, alignItems: "center", flex: "none" }}>
          <Ring level={r.level} nota={r.nota} size={112} />
          <span className="xs" style={{ fontWeight: 700 }}>{TITLE[r.level]}</span>
        </div>
        {rows.length > 0 ? (
          <div className="stack" style={{ gap: 10, flex: 1, minWidth: 0 }}>
            {rows.map((x) => (
              <div key={x.l} className="stack" style={{ gap: 4 }}>
                <span className="between" style={{ alignItems: "baseline" }}>
                  <span className="xs muted">{x.l}</span><b className="small" style={{ fontVariantNumeric: "tabular-nums" }}>{x.v}</b>
                </span>
                <span style={{ height: 5, borderRadius: 3, background: "var(--track)" }}>
                  {x.p != null && <span style={{ display: "block", width: `${x.p}%`, height: 5, borderRadius: 3, background: partColor(x.p) }} />}
                </span>
              </div>
            ))}
          </div>
        ) : <span className="small muted">{r.summary}</span>}
      </Link>
    </section>
  );
}
