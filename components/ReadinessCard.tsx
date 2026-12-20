import Link from "next/link";
import type { Readiness } from "@/lib/readiness";
import type { Checkin } from "@/lib/readiness";
import CheckinCard from "./CheckinCard";

const TITLE = { verde: "Listo para entrenar", ambar: "Precaución", rojo: "Toca recuperar", sin_datos: "Estado de hoy" } as const;

const LEVELS = ["rojo", "ambar", "verde"] as const;
const LEVEL_COLOR = { rojo: "var(--danger)", ambar: "#D99A06", verde: "var(--ok)", sin_datos: "var(--rest)" } as const;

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
        <span style={{ fontSize: size * 0.34, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{nota}</span>
        {size >= 120 && <span className="xs muted">de 100</span>}
      </div>
    </div>
  );
}

export default function ReadinessCard({ r, checkin, header = true }: { r: Readiness; checkin: Checkin | null; header?: boolean }) {
  const m = r.metrics;
  const part = (l: string) => r.notaParts.find((p) => p.label === l)?.value;
  const tiles: { v: string; u: string; l: string; s?: string; p?: number }[] = [];
  if (m.hrv != null) tiles.push({ v: String(m.hrv), u: "ms", l: "VFC", p: part("VFC"), s: m.hrvBase ? `media ~${Math.round(m.hrvBase)}` : undefined });
  if (m.sleepH != null) tiles.push({ v: m.sleepH.toString().replace(".", ","), u: "h", l: "Sueño", p: part("Sueño"), s: m.sleepScore ? `nota ${m.sleepScore}` : undefined });
  if (m.rhr != null) tiles.push({ v: String(m.rhr), u: "ppm", l: "FC reposo", p: part("FC en reposo"), s: m.rhrBase ? `${m.rhr - Math.round(m.rhrBase) > 0 ? "+" : ""}${m.rhr - Math.round(m.rhrBase)} vs media` : undefined });
  if (m.bb != null) tiles.push({ v: String(m.bb), u: "", l: "Body Battery", s: "máx. del día", p: part("Body Battery") });
  return (
    <section className="stack-md" style={{ gap: 12, marginTop: header ? 10 : 0 }}>
      {header && (
        <div className="between" style={{ alignItems: "baseline" }}>
          <h2 className="h3 display" style={{ fontSize: 24 }}>Recuperación</h2>
          <Link href="/recuperacion" className="small" style={{ fontWeight: 700 }}>Ver más</Link>
        </div>
      )}
      <div className="row" style={{ gap: 16 }}>
        <Ring level={r.level} nota={r.nota} size={header ? 88 : 140} />
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <span className="row" style={{ gap: 6 }}>
            <span className={`light ${r.level}`} aria-hidden="true" />
            <b style={{ fontSize: 18 }}>{TITLE[r.level]}</b>
          </span>
          <span className="small" style={{ lineHeight: 1.4, color: "var(--body)" }}>{r.summary}</span>
        </div>
      </div>
      {tiles.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`, gap: 8 }}>
          {tiles.map((t) => (
            <div key={t.l} className="stack" style={{ gap: 1 }}>
              <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
                {t.v}{t.u && <span style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)" }}> {t.u}</span>}
              </span>
              <span className="xs" style={{ fontWeight: 600 }}>{t.l}</span>
              {t.s && <span className="xs muted">{t.s}</span>}
              {t.p != null && (
                <span className="row" style={{ gap: 6, marginTop: "auto", paddingTop: 4 }} aria-label={`Puntúa ${t.p} de 100`}>
                  <span style={{ flex: 1, height: 4, borderRadius: 2, background: "var(--track)" }}>
                    <span style={{ display: "block", width: `${t.p}%`, height: 4, borderRadius: 2, background: t.p >= 70 ? "var(--ok)" : t.p >= 45 ? "#D99A06" : "var(--danger)" }} />
                  </span>
                  <b style={{ fontSize: 11, fontVariantNumeric: "tabular-nums" }}>{t.p}</b>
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
            <Link href="/recuperacion/nota" aria-label="Cómo se calcula la nota" style={{ width: 22, height: 22, borderRadius: 11, border: "1.5px solid var(--border)", color: "var(--muted)", fontSize: 12, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>?</Link>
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
