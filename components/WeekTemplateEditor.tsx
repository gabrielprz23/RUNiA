"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sportColor, type SportDef, type Slot, type TemplateSession, type WeekTemplate } from "@/lib/sports";

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const SLOTS: { v: Slot; l: string }[] = [{ v: "unico", l: "Sin hora" }, { v: "manana", l: "Mañana" }, { v: "tarde", l: "Tarde" }];
const F = 16; // por debajo, el iPhone hace zoom

/** Editor de la semana tipo: qué hace cada día. La usa el entrenador al planificar. */
export default function WeekTemplateEditor({ initial, sports, onChange }: { initial: WeekTemplate; sports: SportDef[]; onChange?: (t: WeekTemplate) => void }) {
  const router = useRouter();
  const [days, setDays] = useState<TemplateSession[][]>(() => structuredClone(initial.days).map((d) => d.filter((s) => s.sport !== "descanso" || s.nota)));
  const [notas, setNotas] = useState(initial.notas ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const options = [...sports, { key: "descanso", label: "Descanso" } as SportDef];

  const update = (fn: (d: TemplateSession[][]) => void) => { setMsg(null); setDays((prev) => { const n = structuredClone(prev); fn(n); onChange?.({ days: n, notas }); return n; }); };

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/week-template", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ days, notas }) });
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido guardar");
      setMsg({ ok: true, text: "Guardada. Tu entrenador la usará al planificar." });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 10, marginTop: 10 }}>
      {days.map((day, di) => (
        <div key={di} className="stack" style={{ gap: 6, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
          <div className="between">
            <b className="small">{DAYS[di]}</b>
            {day.length < 3 && (
              <button type="button" className="link-btn" style={{ fontSize: 13 }} onClick={() => update((d) => { d[di].push({ sport: "running", slot: "unico" }); })}>+ Añadir</button>
            )}
          </div>
          {day.length === 0 && <span className="small muted">Descanso</span>}
          {day.map((s, si) => (
            <div key={si} className="stack" style={{ gap: 6, padding: 8, borderRadius: 12, background: "var(--sunken)" }}>
              <div className="row" style={{ gap: 6 }}>
                <i aria-hidden="true" style={{ width: 4, alignSelf: "stretch", borderRadius: 2, background: sportColor(s.sport), flex: "none" }} />
                <label className="sr-only" htmlFor={`ws-${di}-${si}`}>Deporte</label>
                <select id={`ws-${di}-${si}`} className="select" style={{ flex: 1, minWidth: 0, padding: "8px 8px", fontSize: F }} value={s.sport}
                  onChange={(e) => update((d) => { d[di][si].sport = e.target.value; })}>
                  {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
                <label className="sr-only" htmlFor={`wt-${di}-${si}`}>Hora</label>
                <select id={`wt-${di}-${si}`} className="select" style={{ width: 112, flex: "none", padding: "8px 8px", fontSize: F }} value={s.slot}
                  onChange={(e) => update((d) => { d[di][si].slot = e.target.value as Slot; })}>
                  {SLOTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                </select>
                <button type="button" className="icon-btn" aria-label={`Quitar sesión del ${DAYS[di]}`} style={{ width: 32, height: 32, flex: "none" }}
                  onClick={() => update((d) => { d[di].splice(si, 1); })}>×</button>
              </div>
              <input className="input" aria-label="Nota" style={{ padding: "8px 10px", fontSize: F }} value={s.nota ?? ""} placeholder="Notas"
                onChange={(e) => update((d) => { d[di][si].nota = e.target.value; })} />
            </div>
          ))}
        </div>
      ))}
      <div className="field" style={{ paddingTop: 10, borderTop: "1px solid var(--border)" }}>
        <label htmlFor="wt-notas">Algo más que deba saber tu entrenador</label>
        <textarea id="wt-notas" className="textarea" style={{ minHeight: 60, fontSize: F }} value={notas} onChange={(e) => { setMsg(null); setNotas(e.target.value); onChange?.({ days, notas: e.target.value }); }}
          placeholder="Notas" />
      </div>
      {!onChange && <button type="button" className="btn" onClick={save} disabled={busy}>{busy ? "Guardando…" : "Guardar semana tipo"}</button>}
      {msg && <span className={msg.ok ? "small" : "error"} style={msg.ok ? { color: "var(--ok)" } : undefined}>{msg.text}</span>}
    </div>
  );
}
