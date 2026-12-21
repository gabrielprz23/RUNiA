"use client";
import { useRef, useState } from "react";
import { BoardPart, BoardLine, UNITS, letter } from "@/lib/board";
import { Exercise, GROUP_LABEL, findExercise, searchExercises, type Unit } from "@/lib/exercises";

const emptyLine = (): BoardLine => ({ ejercicio: "", cantidad: "", unidad: "", peso: "" });
const emptyPart = (): BoardPart => ({ nombre: "", grupos: [{ lineas: [emptyLine()] }] });
const swap = <T,>(arr: T[], i: number, j: number) => { if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
const F = 16; // 16px: por debajo, el iPhone hace zoom al escribir

/** Editar la pizarra: partes (EMOM, For Time…) → apartados a), b)… → ejercicios. */
export default function BoardEditor({ id, initial, notas: notasIni, catalog: catalogIni, thumb, onCancel }: {
  id: number; initial?: BoardPart[]; notas?: string | null; catalog: Exercise[];
  /** Modo revisión tras leer una foto nueva: se guarda con esta miniatura y siempre se analiza. */
  thumb?: string; onCancel?: () => void;
}) {
  const review = !!thumb;
  const uid = review ? `r${id}` : String(id); // ids distintos si el editor normal también está en la página
  const [parts, setParts] = useState<BoardPart[]>(initial?.length ? structuredClone(initial) : [emptyPart()]);
  const [catalog, setCatalog] = useState<Exercise[]>(catalogIni);
  const [notas, setNotas] = useState(notasIni ?? "");
  const [reanalyze, setReanalyze] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const update = (fn: (p: BoardPart[]) => void) => setParts((prev) => { const next = structuredClone(prev); fn(next); return next; });

  /** Mueve un ejercicio arriba/abajo; si está en el borde, pasa al apartado de al lado. */
  const moveLine = (pi: number, gi: number, li: number, dir: -1 | 1) => update((ps) => {
    const gs = ps[pi].grupos;
    const ls = gs[gi].lineas;
    const j = li + dir;
    if (j >= 0 && j < ls.length) { swap(ls, li, j); return; }
    const target = gs[gi + dir];
    if (!target) return;
    const [line] = ls.splice(li, 1);
    if (dir < 0) target.lineas.push(line); else target.lineas.unshift(line);
    if (!ls.length) gs.splice(gi, 1);
  });

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/board/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, partes: parts, notas, reanalyze: review || reanalyze, thumb }) });
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido guardar");
      if (data.analysisError) {
        setErr(`Guardado, pero el análisis ha fallado: ${data.analysisError}`);
        setTimeout(() => window.location.reload(), 3500);
        return;
      }
      window.location.reload();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="stack-md" style={{ gap: 14, marginTop: 10 }}>
      {review && (
        <div className="stack" style={{ gap: 6 }}>
          <b className="small">Revisa lo que he leído</b>
          <span className="small muted">Si has hecho otros ejercicios, otras repeticiones u otro peso, cámbialo aquí. No se guarda nada hasta que le des a «Guardar y analizar».</span>
          <details>
            <summary className="xs muted" style={{ cursor: "pointer" }}>Ver foto</summary>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumb} alt="Foto de la pizarra" style={{ width: "100%", borderRadius: 12, marginTop: 8 }} />
          </details>
        </div>
      )}
      {parts.map((p, pi) => (
        <div key={pi} className="stack" style={{ gap: 10, padding: 10, borderRadius: 14, border: "1px solid var(--border-strong)" }}>
          <div className="row" style={{ gap: 4 }}>
            <label className="sr-only" htmlFor={`pn-${uid}-${pi}`}>Nombre de la parte {pi + 1}</label>
            <input id={`pn-${uid}-${pi}`} className="input" style={{ flex: 1, minWidth: 0, padding: "10px 12px", fontWeight: 600, fontSize: F }} value={p.nombre} placeholder="EMOM 6', For Time…"
              onChange={(e) => update((ps) => { ps[pi].nombre = e.target.value; })} />
            <Btn label={`Subir parte ${pi + 1}`} disabled={pi === 0} onClick={() => update((ps) => swap(ps, pi, pi - 1))}>↑</Btn>
            <Btn label={`Bajar parte ${pi + 1}`} disabled={pi === parts.length - 1} onClick={() => update((ps) => swap(ps, pi, pi + 1))}>↓</Btn>
            <Btn label={`Quitar parte ${pi + 1}`} onClick={() => update((ps) => { ps.splice(pi, 1); if (!ps.length) ps.push(emptyPart()); })}>×</Btn>
          </div>

          {p.grupos.map((g, gi) => (
            <div key={gi} className="stack" style={{ gap: 6, padding: 8, borderRadius: 12, background: "var(--sunken)" }}>
              <div className="row" style={{ gap: 4 }}>
                <b className="small" style={{ flex: 1 }}>{letter(gi)})</b>
                <Btn small label={`Subir apartado ${letter(gi)}`} disabled={gi === 0} onClick={() => update((ps) => swap(ps[pi].grupos, gi, gi - 1))}>↑</Btn>
                <Btn small label={`Bajar apartado ${letter(gi)}`} disabled={gi === p.grupos.length - 1} onClick={() => update((ps) => swap(ps[pi].grupos, gi, gi + 1))}>↓</Btn>
                <button type="button" className="link-btn" style={{ color: "var(--muted)", marginLeft: 6 }} onClick={() => update((ps) => { ps[pi].grupos.splice(gi, 1); if (!ps[pi].grupos.length) ps[pi].grupos.push({ lineas: [emptyLine()] }); })}>Quitar</button>
              </div>
              {g.lineas.map((l, li) => {
                const first = gi === 0 && li === 0;
                const last = gi === p.grupos.length - 1 && li === g.lineas.length - 1;
                const fid = `${uid}-${pi}-${gi}-${li}`;
                return (
                  <div key={li} className="stack" style={{ gap: 4, paddingBottom: li < g.lineas.length - 1 ? 6 : 0, borderBottom: li < g.lineas.length - 1 ? "1px solid var(--border)" : 0 }}>
                    <div className="row" style={{ gap: 4, alignItems: "flex-start" }}>
                      <ExercisePicker
                        id={`le-${fid}`}
                        value={l.ejercicio}
                        catalog={catalog}
                        onText={(t) => update((ps) => { ps[pi].grupos[gi].lineas[li].ejercicio = t; })}
                        onPick={(ex) => update((ps) => { const x = ps[pi].grupos[gi].lineas[li]; x.ejercicio = ex.corto; x.unidad = ex.unidad; })}
                        onCreated={(ex) => setCatalog((c) => [...c.filter((x) => x.corto !== ex.corto), ex])}
                      />
                      <Btn small label="Subir ejercicio" disabled={first} onClick={() => moveLine(pi, gi, li, -1)}>↑</Btn>
                      <Btn small label="Bajar ejercicio" disabled={last} onClick={() => moveLine(pi, gi, li, 1)}>↓</Btn>
                      <Btn small label="Quitar ejercicio" onClick={() => update((ps) => { const ls = ps[pi].grupos[gi].lineas; ls.splice(li, 1); if (!ls.length) ls.push(emptyLine()); })}>×</Btn>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      <label className="sr-only" htmlFor={`lq-${fid}`}>Cantidad</label>
                      <input id={`lq-${fid}`} className="input" style={{ flex: 1, minWidth: 0, padding: "9px 10px", fontSize: F }} value={l.cantidad} placeholder="Cantidad" inputMode="decimal"
                        onChange={(e) => update((ps) => { ps[pi].grupos[gi].lineas[li].cantidad = e.target.value; })} />
                      <label className="sr-only" htmlFor={`lu-${fid}`}>Unidad</label>
                      <select id={`lu-${fid}`} className="select" style={{ width: 82, flex: "none", padding: "9px 8px", fontSize: F }} value={l.unidad}
                        onChange={(e) => update((ps) => { ps[pi].grupos[gi].lineas[li].unidad = e.target.value; })}>
                        <option value="">—</option>
                        {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                      <label className="sr-only" htmlFor={`lp-${fid}`}>Peso en kg</label>
                      <div style={{ position: "relative", width: 86, flex: "none" }}>
                        <input id={`lp-${fid}`} className="input" style={{ padding: "9px 26px 9px 10px", fontSize: F }} value={l.peso ?? ""} placeholder="Peso" inputMode="decimal"
                          onChange={(e) => update((ps) => { ps[pi].grupos[gi].lineas[li].peso = e.target.value; })} />
                        <span className="xs muted" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}>kg</span>
                      </div>
                    </div>
                  </div>
                );
              })}
              <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => update((ps) => { ps[pi].grupos[gi].lineas.push(emptyLine()); })}>+ Ejercicio</button>
            </div>
          ))}
          <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => update((ps) => { ps[pi].grupos.push({ lineas: [emptyLine()] }); })}>+ Apartado {letter(p.grupos.length)})</button>
        </div>
      ))}
      <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => update((ps) => { ps.push(emptyPart()); })}>+ Parte</button>

      <div className="field">
        <label htmlFor={`nt-${uid}`}>Notas</label>
        <textarea id={`nt-${uid}`} className="textarea" style={{ minHeight: 64 }} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Tiempo final, cómo te has sentido…" />
      </div>
      {!review && (
        <label className="row small" style={{ gap: 8 }}>
          <input type="checkbox" checked={reanalyze} onChange={(e) => setReanalyze(e.target.checked)} /> {initial?.length ? "Volver a analizar" : "Analizar al guardar"}
        </label>
      )}
      <button type="button" className="btn" onClick={save} disabled={busy}>
        {busy ? (review || reanalyze ? "Guardando y analizando…" : "Guardando…") : review ? "Guardar y analizar" : "Guardar"}
      </button>
      {busy && (review || reanalyze) && <span className="xs muted" style={{ textAlign: "center" }}>El análisis puede tardar 1-2 minutos. No cierres la app.</span>}
      {review && onCancel && !busy && (
        <button type="button" className="link-btn" style={{ alignSelf: "center", color: "var(--muted)" }} onClick={onCancel}>Descartar esta foto</button>
      )}
      {err && <span className="error">{err}</span>}
    </div>
  );
}

function Btn({ label, onClick, disabled, small, children }: { label: string; onClick: () => void; disabled?: boolean; small?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} disabled={disabled} onClick={onClick}
      style={{ width: small ? 30 : 34, height: small ? 30 : 34, borderRadius: 10, flex: "none", fontSize: 15, opacity: disabled ? 0.3 : 1, marginTop: small ? 4 : 0 }}>
      {children}
    </button>
  );
}

/** Campo de ejercicio con desplegable del catálogo y opción de crear uno nuevo. */
function ExercisePicker({ id, value, catalog, onText, onPick, onCreated }: {
  id: string; value: string; catalog: Exercise[];
  onText: (t: string) => void; onPick: (ex: Exercise) => void; onCreated: (ex: Exercise) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // null = mostrar todo (al abrir)
  const [creating, setCreating] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const known = findExercise(catalog, value);
  const results = searchExercises(catalog, query ?? "");
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault(); // que el campo no pierda el foco al tocar la lista

  const pick = (ex: Exercise) => { onPick(ex); setOpen(false); setQuery(null); };

  return (
    <div style={{ flex: 1, minWidth: 0, position: "relative" }}>
      <label className="sr-only" htmlFor={id}>Ejercicio</label>
      <input id={id} className="input" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
        style={{ padding: "9px 10px", fontSize: F, fontWeight: 600, borderColor: value && !known ? "var(--hybrid)" : undefined }}
        value={value} placeholder="Ejercicio"
        onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); setQuery(null); }}
        onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150); }}
        onChange={(e) => { onText(e.target.value); setQuery(e.target.value); setOpen(true); }} />
      {known && !open && known.corto !== known.nombre && <span className="xs muted" style={{ display: "block", marginTop: 2, paddingLeft: 2 }}>{known.nombre}</span>}
      {value && !known && !open && !creating && (
        <span className="xs" style={{ display: "block", marginTop: 2, paddingLeft: 2, color: "var(--hybrid-ink)" }}>
          No está en tu lista · <button type="button" className="link-btn" style={{ fontSize: 12, minHeight: 0 }} onClick={() => setCreating(true)}>Añadirlo</button>
        </span>
      )}

      {open && (
        <div role="listbox" onPointerDown={keep} onMouseDown={keep}
          style={{ position: "absolute", zIndex: 30, left: 0, right: -100, top: "calc(100% + 4px)", maxHeight: 260, overflowY: "auto", background: "var(--surface)", border: "1px solid var(--border-strong)", borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,.18)", WebkitOverflowScrolling: "touch" }}>
          {results.map((ex, i) => {
            const header = !query && (i === 0 || results[i - 1].grupo !== ex.grupo);
            return (
              <div key={ex.corto}>
                {header && <div className="xs muted" style={{ padding: "8px 12px 2px", fontWeight: 600 }}>{GROUP_LABEL[ex.grupo]}</div>}
                <button type="button" role="option" aria-selected={known?.corto === ex.corto} onClick={() => pick(ex)}
                  style={{ display: "flex", width: "100%", justifyContent: "space-between", gap: 8, padding: "10px 12px", background: known?.corto === ex.corto ? "var(--accent-soft)" : "none", border: 0, textAlign: "left", color: "var(--ink)", fontSize: 15, cursor: "pointer" }}>
                  <span>{ex.nombre}{ex.corto !== ex.nombre && <span className="muted"> ({ex.corto})</span>}</span>
                  <span className="xs muted" style={{ flex: "none" }}>{ex.unidad}</span>
                </button>
              </div>
            );
          })}
          {!results.length && <div className="small muted" style={{ padding: "10px 12px" }}>Nada con «{query}»</div>}
          <button type="button" onClick={() => { setOpen(false); setCreating(true); }}
            style={{ display: "block", width: "100%", padding: "11px 12px", background: "none", border: 0, borderTop: "1px solid var(--border)", textAlign: "left", color: "var(--accent-ink)", fontWeight: 600, fontSize: 15, cursor: "pointer" }}>
            + Nuevo ejercicio{query ? ` «${query}»` : ""}
          </button>
        </div>
      )}

      {creating && (
        <NewExercise initial={value.replace(/\s*\?$/, "")} onCancel={() => setCreating(false)}
          onSaved={(ex) => { onCreated(ex); onPick(ex); setCreating(false); }} />
      )}
    </div>
  );
}

function NewExercise({ initial, onSaved, onCancel }: { initial: string; onSaved: (ex: Exercise) => void; onCancel: () => void }) {
  const [corto, setCorto] = useState(initial);
  const [nombre, setNombre] = useState("");
  const [unidad, setUnidad] = useState<Unit>("reps");
  const [peso, setPeso] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/exercises", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ corto, nombre, unidad, peso }) });
      const data = await res.json().catch(() => ({ error: `Error ${res.status}` }));
      if (!res.ok) throw new Error(data.error || "No se ha podido guardar");
      onSaved(data.exercise as Exercise);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 8, marginTop: 6, padding: 10, borderRadius: 12, background: "var(--surface)", border: "1px solid var(--border-strong)" }}>
      <b className="small">Nuevo ejercicio</b>
      <input className="input" aria-label="Nombre corto (como en la pizarra)" style={{ padding: "9px 10px", fontSize: F }} value={corto} onChange={(e) => setCorto(e.target.value)} placeholder="Corto, como en la pizarra (p. ej. HSPU)" />
      <input className="input" aria-label="Nombre completo" style={{ padding: "9px 10px", fontSize: F }} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre completo (opcional)" />
      <div className="row" style={{ gap: 10 }}>
        <select className="select" aria-label="Unidad" style={{ width: 96, padding: "9px 8px", fontSize: F }} value={unidad} onChange={(e) => setUnidad(e.target.value as Unit)}>
          {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={peso} onChange={(e) => setPeso(e.target.checked)} /> Lleva peso</label>
      </div>
      <div className="row" style={{ gap: 14 }}>
        <button type="button" className="btn" style={{ padding: "9px 16px", fontSize: 15 }} disabled={busy || !corto.trim()} onClick={save}>{busy ? "Guardando…" : "Añadir a la lista"}</button>
        <button type="button" className="link-btn" style={{ color: "var(--muted)" }} onClick={onCancel}>Cancelar</button>
      </div>
      {err && <span className="error">{err}</span>}
    </div>
  );
}
