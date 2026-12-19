import Link from "next/link";
import type { Readiness } from "@/lib/readiness";
import type { Checkin } from "@/lib/readiness";
import CheckinCard from "./CheckinCard";

const TITLE = { verde: "Listo para entrenar", ambar: "Precaución", rojo: "Toca recuperar", sin_datos: "Estado de hoy" } as const;

const LEVELS = ["rojo", "ambar", "verde"] as const;
const LEVEL_COLOR = { rojo: "var(--danger)", ambar: "#D99A06", verde: "var(--ok)", sin_datos: "var(--rest)" } as const;

/** Semáforo en anillo: tres arcos, el del estado de hoy encendido. */
function Ring({ level }: { level: Readiness["level"] }) {
  const r = 34, c = 2 * Math.PI * r, seg = c / 3, gap = 6;
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true" style={{ flex: "none" }}>
      {LEVELS.map((l, i) => (
        <circle key={l} cx="44" cy="44" r={r} fill="none" strokeWidth="9" strokeLinecap="round"
          stroke={l === level ? LEVEL_COLOR[l] : "var(--track)"}
          strokeDasharray={`${seg - gap} ${c - seg + gap}`} strokeDashoffset={-i * seg} transform="rotate(150 44 44)" />
      ))}
    </svg>
  );
}

export default function ReadinessCard({ r, checkin, header = true }: { r: Readiness; checkin: Checkin | null; header?: boolean }) {
  const m = r.metrics;
  const tiles: { v: string; u: string; l: string; s?: string }[] = [];
  if (m.hrv != null) tiles.push({ v: String(m.hrv), u: "ms", l: "VFC", s: m.hrvBase ? `media ~${Math.round(m.hrvBase)}` : undefined });
  if (m.sleepH != null) tiles.push({ v: m.sleepH.toString().replace(".", ","), u: "h", l: "Sueño", s: m.sleepScore ? `nota ${m.sleepScore}` : undefined });
  if (m.rhr != null) tiles.push({ v: String(m.rhr), u: "ppm", l: "FC reposo", s: m.rhrBase ? `${m.rhr - Math.round(m.rhrBase) > 0 ? "+" : ""}${m.rhr - Math.round(m.rhrBase)} vs media` : undefined });
  if (m.bb != null) tiles.push({ v: String(m.bb), u: "", l: "Body Battery" });
  return (
    <section className="stack-md" style={{ gap: 12, marginTop: header ? 10 : 0 }}>
      {header && (
        <div className="between" style={{ alignItems: "baseline" }}>
          <h2 className="h3 display" style={{ fontSize: 24 }}>Recuperación</h2>
          <Link href="/recuperacion" className="small" style={{ fontWeight: 700 }}>Ver más</Link>
        </div>
      )}
      <div className="row" style={{ gap: 14 }}>
        <Ring level={r.level} />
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
            </div>
          ))}
        </div>
      )}
      <div className="stack" style={{ gap: 4, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
        <span className="label">Qué hacer hoy</span>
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
