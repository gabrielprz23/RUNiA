"use client";
import { useEffect, useRef, useState } from "react";
import WeekTemplateEditor from "./WeekTemplateEditor";
import KeysForm from "./KeysForm";
import InstallHint from "./InstallHint";
import { APP_INITIAL, APP_NAME, APP_TAGLINE } from "@/lib/brand";
import type { SportDef, WeekTemplate } from "@/lib/sports";
import { EMPTY_ONBOARDING, type OnboardingData } from "@/lib/onboarding-data";

// Bienvenida: la primera vez que alguien abre su RUNiA.
// Le explica la app, conecta su reloj y su IA, trae su historial de Garmin y le pregunta lo que Garmin no sabe.

interface Caps {
  desde: string | null; actividades: number; carreras: number;
  km_semana_media: number | null; km_semana_max: number | null; carreras_semana: number | null;
  tirada_larga: { km: number; ritmo: string; fecha: string } | null;
  rodaje: { ritmo: string; fc: number | null; n: number } | null;
  mejores: { distancia: string; metros: number; segundos: number; fecha: string }[];
  vo2max: number | null; fc_max: number | null;
  tipos: { tipo: string; n: number }[]; otros: { deporte: string; por_semana: number }[];
}

const STORE = "runia_bienvenida_v1";
const F = 16; // por debajo, el iPhone hace zoom al escribir
const STEPS = ["Bienvenida", "Funciones", "Conexiones", "Datos personales", "Semana tipo", "Historial", "Experiencia", "Objetivo", "Plan"];
const DISTANCES = ["5K", "10K", "Media maratón", "Maratón", "Trail", "HYROX", "DEKA FIT", "DEKA MILE", "Otra"];

const hms = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.round(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
};
const es = (n: number | null) => (n == null ? "—" : n.toLocaleString("es-ES", { maximumFractionDigits: 1 }));
const fecha = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
const todayYmd = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

function load<T>(fallback: T): T {
  try { const raw = localStorage.getItem(STORE); return raw ? { ...fallback, ...JSON.parse(raw) } : fallback; } catch { return fallback; }
}

export default function Onboarding({ initialWeek, sports }: { initialWeek: WeekTemplate; sports: SportDef[] }) {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<OnboardingData>(EMPTY_ONBOARDING);
  const [week, setWeek] = useState<WeekTemplate>(initialWeek);
  const [caps, setCaps] = useState<Caps | null>(null);
  const [ready, setReady] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // Si cierra la app a medias, sigue donde lo dejó
  useEffect(() => {
    const s = load({ step: 0, data: EMPTY_ONBOARDING, caps: null as Caps | null });
    setStep(Math.min(s.step, 7));
    setData({ ...EMPTY_ONBOARDING, ...s.data, marks: { ...EMPTY_ONBOARDING.marks, ...s.data?.marks }, event: { ...EMPTY_ONBOARDING.event, ...s.data?.event } });
    setCaps(s.caps);
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(STORE, JSON.stringify({ step, data, caps })); } catch { /* sin almacenamiento */ }
  }, [step, data, caps, ready]);

  const go = (n: number) => { setStep(n); requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" })); };
  const set = <K extends keyof OnboardingData>(k: K, v: OnboardingData[K]) => setData((d) => ({ ...d, [k]: v }));

  if (!ready) return <main className="screen no-tabs" />;

  return (
    <main className="screen no-tabs" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <div ref={top} className="stack" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 4 }} aria-label={`Paso ${step + 1} de ${STEPS.length}: ${STEPS[step]}`}>
          {STEPS.map((_, i) => <i key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? "var(--accent)" : "var(--track)" }} />)}
        </div>
      </div>

      {step === 0 && <Intro onNext={() => go(1)} />}
      {step === 1 && <HowItWorks onBack={() => go(0)} onNext={() => go(2)} />}
      {step === 2 && <Connections onBack={() => go(1)} onNext={() => go(3)} />}
      {step === 3 && <AboutYou data={data} set={set} onBack={() => go(2)} onNext={() => go(4)} />}
      {step === 4 && <YourWeek data={data} set={set} week={week} setWeek={setWeek} sports={sports} onBack={() => go(3)} onNext={() => go(5)} />}
      {step === 5 && <Import caps={caps} setCaps={setCaps} onBack={() => go(4)} onNext={() => go(6)} />}
      {step === 6 && <Experience data={data} set={set} caps={caps} onBack={() => go(5)} onNext={() => go(7)} />}
      {step === 7 && <Goal data={data} set={set} onBack={() => go(6)} onNext={() => go(8)} />}
      {step === 8 && <Finish data={data} onBack={() => go(7)} />}
    </main>
  );
}

// ---------- Piezas comunes ----------
function Nav({ onBack, onNext, next = "Siguiente", disabled }: { onBack?: () => void; onNext: () => void; next?: string; disabled?: boolean }) {
  return (
    <div className="row" style={{ gap: 10 }}>
      {onBack && <button type="button" className="btn secondary" style={{ flex: "none", width: 110 }} onClick={onBack}>Atrás</button>}
      <button type="button" className="btn" onClick={onNext} disabled={disabled}>{next}</button>
    </div>
  );
}
function Field({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span className="xs muted">{hint}</span>}
    </div>
  );
}
const inputStyle = { fontSize: F };

// ---------- 1. Hola ----------
function Intro({ onNext }: { onNext: () => void }) {
  return (
    <>
      <div className="stack" style={{ alignItems: "center", gap: 8, marginTop: 24, textAlign: "center" }}>
        <span className="avatar display" style={{ width: 64, height: 64, fontSize: 26, borderRadius: 18 }}>{APP_INITIAL}</span>
        <h1 className="h1 display">{APP_NAME}</h1>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>{APP_TAGLINE}</p>
      </div>
      <section className="card">
        <b>Configuración inicial</b>
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Conexión con tu reloj</li>
          <li>Importación de tu último año de actividad</li>
          <li>Disponibilidad semanal, experiencia y objetivos</li>
        </ul>
        <p className="small muted" style={{ margin: 0 }}>Duración aproximada: 10 minutos. Al terminar recibirás una valoración inicial y tu primer plan semanal.</p>
      </section>
      <InstallHint />
      <Nav onNext={onNext} next="Empezar" />
    </>
  );
}

// ---------- 2. Cómo funciona ----------
function HowItWorks({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const items: [string, string][] = [
    ["Plan semanal", "Cada domingo recibes un plan adaptado a tu objetivo, tu disponibilidad y tu estado de forma, que integra todos tus deportes. Las sesiones de carrera se envían a tu reloj."],
    ["Análisis de cada sesión", "Las actividades se sincronizan automáticamente y se comparan con lo planificado."],
    ["Recuperación", "Tu sueño, tu variabilidad cardiaca y tu frecuencia en reposo determinan cada día la intensidad recomendada."],
    ["Entrenador", "Un chat para resolver dudas, comunicar molestias o cambios de agenda y ajustar el plan."],
  ];
  return (
    <>
      <h2 className="h2 display">Cómo funciona</h2>
      <section className="card" style={{ gap: 16 }}>
        {items.map(([t, d], i) => (
          <div key={t} className="row" style={{ alignItems: "flex-start", gap: 12 }}>
            <span className="avatar" style={{ width: 28, height: 28, fontSize: 13, borderRadius: 9, flex: "none" }}>{i + 1}</span>
            <div className="stack" style={{ gap: 2 }}><b>{t}</b><span className="small muted" style={{ lineHeight: 1.5 }}>{d}</span></div>
          </div>
        ))}
      </section>
      <Nav onBack={onBack} onNext={onNext} />
    </>
  );
}

// ---------- 3. Conexiones ----------
function Connections({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const [ok, setOk] = useState(false);
  return (
    <>
      <h2 className="h2 display">Conexiones</h2>
      <p className="small muted" style={{ margin: 0, lineHeight: 1.5 }}>Servicios gratuitos. Se configuran una sola vez y las claves se guardan cifradas.</p>
      <KeysForm onReady={setOk} />
      <Nav onBack={onBack} onNext={onNext} disabled={!ok} />
    </>
  );
}

// ---------- 4. Tú ----------
type SetFn = <K extends keyof OnboardingData>(k: K, v: OnboardingData[K]) => void;
function AboutYou({ data, set, onBack, onNext }: { data: OnboardingData; set: SetFn; onBack: () => void; onNext: () => void }) {
  return (
    <>
      <h2 className="h2 display">Datos personales</h2>
      <section className="card">
        <Field id="ob-name" label="Nombre"><input id="ob-name" className="input" style={inputStyle} value={data.name} onChange={(e) => set("name", e.target.value)} autoComplete="given-name" /></Field>
        <div className="grid2">
          <Field id="ob-birth" label="Fecha de nacimiento"><input id="ob-birth" type="date" className="input" style={inputStyle} value={data.birth_date} onChange={(e) => set("birth_date", e.target.value)} /></Field>
          <Field id="ob-sex" label="Sexo">
            <select id="ob-sex" className="select" style={inputStyle} value={data.sex} onChange={(e) => set("sex", e.target.value)}>
              <option value="">—</option><option>Hombre</option><option>Mujer</option>
            </select>
          </Field>
        </div>
        <div className="grid2">
          <Field id="ob-w" label="Peso (kg)"><input id="ob-w" inputMode="decimal" className="input" style={inputStyle} value={data.weight_kg} onChange={(e) => set("weight_kg", e.target.value)} /></Field>
          <Field id="ob-h" label="Altura (cm)"><input id="ob-h" inputMode="numeric" className="input" style={inputStyle} value={data.height_cm} onChange={(e) => set("height_cm", e.target.value)} /></Field>
        </div>
        <Field id="ob-home" label="Lugar de entrenamiento" hint="Localidad. Se usa para la previsión del tiempo.">
          <input id="ob-home" className="input" style={inputStyle} value={data.home} onChange={(e) => set("home", e.target.value)} placeholder="Huelva" />
        </Field>
      </section>
      <Nav onBack={onBack} onNext={onNext} disabled={!data.name.trim()} />
    </>
  );
}

// ---------- 5. Tu semana ----------
function YourWeek({ data, set, week, setWeek, sports, onBack, onNext }: { data: OnboardingData; set: SetFn; week: WeekTemplate; setWeek: (w: WeekTemplate) => void; sports: SportDef[]; onBack: () => void; onNext: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const hasSomething = week.days.some((d) => d.some((s) => s.sport !== "descanso"));
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/week-template", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(week) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se ha podido guardar");
      onNext();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <h2 className="h2 display">Semana tipo</h2>
      <p className="small muted" style={{ margin: 0, lineHeight: 1.5 }}>Indica los deportes que practicas cada día. Es la base de tu planificación. Los días sin actividad se dejan vacíos.</p>
      <section className="card">
        <WeekTemplateEditor initial={week} sports={sports} onChange={setWeek} />
      </section>
      <section className="card">
        <Field id="ob-time" label="Tiempo por sesión entre semana">
          <select id="ob-time" className="select" style={inputStyle} value={data.session_time} onChange={(e) => set("session_time", e.target.value)}>
            <option value="">—</option><option>Menos de 45 minutos</option><option>45-60 minutos</option><option>60-90 minutos</option><option>Más de 90 minutos</option>
          </select>
        </Field>
        <label className="row small" style={{ gap: 10 }}><input type="checkbox" checked={data.track} onChange={(e) => set("track", e.target.checked)} style={{ width: 20, height: 20 }} /> Acceso a pista de atletismo</label>
        <label className="row small" style={{ gap: 10 }}><input type="checkbox" checked={data.gym} onChange={(e) => set("gym", e.target.checked)} style={{ width: 20, height: 20 }} /> Acceso a gimnasio o entrenamiento de fuerza</label>
      </section>
      {err && <span className="error">{err}</span>}
      {!hasSomething && <span className="xs muted">Añade al menos un día de entrenamiento.</span>}
      <Nav onBack={onBack} onNext={save} disabled={busy || !hasSomething} next={busy ? "Guardando…" : "Siguiente"} />
    </>
  );
}

// ---------- 6. Tus datos de Garmin ----------
function Import({ caps, setCaps, onBack, onNext }: { caps: Caps | null; setCaps: (c: Caps) => void; onBack: () => void; onNext: () => void }) {
  const [progress, setProgress] = useState<{ chunk: number; total: number; nuevas: number; desde?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const running = useRef(false);
  const start = async () => {
    if (running.current) return;
    running.current = true; setErr(null);
    let total = 8, nuevas = 0;
    try {
      for (let chunk = 0; chunk < total; chunk++) {
        setProgress({ chunk, total, nuevas });
        const r = await fetch("/api/onboarding/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chunk }) });
        const j = await r.json().catch(() => ({ errores: [`Error ${r.status}`] }));
        if (!r.ok) throw new Error(j.errores?.[0] || `Error ${r.status}`);
        total = j.total; nuevas += j.nuevas || 0;
        setProgress({ chunk: chunk + 1, total, nuevas, desde: j.desde });
        if (j.capacidades) setCaps(j.capacidades);
      }
    } catch (e) { setErr((e as Error).message); } finally { running.current = false; }
  };
  useEffect(() => { if (!caps) start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <h2 className="h2 display">Datos del reloj</h2>
      {!caps && (
        <section className="card">
          <span className="small">Importando tu último año de actividad…</span>
          <div style={{ height: 8, borderRadius: 4, background: "var(--track)", overflow: "hidden" }}>
            <i style={{ display: "block", height: "100%", width: `${progress ? Math.round((progress.chunk / progress.total) * 100) : 3}%`, background: "var(--accent)", transition: "width .4s" }} />
          </div>
          <span className="xs muted">{progress ? `${progress.nuevas} actividades${progress.desde ? ` · hasta ${fecha(progress.desde)}` : ""}` : "Empezando…"}</span>
          {err && <><span className="error">{err}</span><button type="button" className="btn secondary" onClick={start}>Reintentar</button></>}
        </section>
      )}
      {caps && <CapsView caps={caps} />}
      <Nav onBack={onBack} onNext={onNext} disabled={!caps} />
    </>
  );
}

function CapsView({ caps }: { caps: Caps }) {
  if (!caps.actividades) return (
    <section className="card"><p style={{ margin: 0, lineHeight: 1.5 }}>No hay actividades en tu reloj. Tu plan se basará en la información del siguiente paso.</p></section>
  );
  const rows: [string, string][] = [];
  if (caps.km_semana_media != null) rows.push(["Kilómetros por semana", `${es(caps.km_semana_media)} km de media (máx. ${es(caps.km_semana_max)})`]);
  if (caps.carreras_semana != null) rows.push(["Salidas a correr", `${es(caps.carreras_semana)} por semana`]);
  if (caps.tirada_larga) rows.push(["Tirada más larga", `${es(caps.tirada_larga.km)} km a ${caps.tirada_larga.ritmo}`]);
  if (caps.rodaje) rows.push(["Rodaje suave típico", `${caps.rodaje.ritmo}${caps.rodaje.fc ? ` · ${caps.rodaje.fc} ppm` : ""}`]);
  if (caps.vo2max) rows.push(["VO2máx", es(caps.vo2max)]);
  if (caps.fc_max) rows.push(["FC máxima", `${caps.fc_max} ppm`]);
  return (
    <>
      <section className="card" style={{ gap: 10 }}>
        <span className="small muted">{caps.actividades} actividades desde el {caps.desde ? fecha(caps.desde) : "—"}.</span>
        {rows.map(([k, v]) => <div key={k} className="between small" style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}><span className="muted">{k}</span><b style={{ textAlign: "right" }}>{v}</b></div>)}
      </section>
      {caps.mejores.length > 0 && (
        <section className="card" style={{ gap: 10 }}>
          <span className="label">Mejores tramos</span>
          {caps.mejores.map((b) => <div key={b.metros} className="between small"><span>{b.distancia}</span><span><b>{hms(b.segundos)}</b> <span className="muted xs">{fecha(b.fecha)}</span></span></div>)}
          <span className="xs muted">Calculados a partir de tus actividades.</span>
        </section>
      )}
      {caps.otros.length > 0 && <p className="small muted" style={{ margin: 0 }}>Otros deportes: {caps.otros.map((o) => `${o.deporte} (${es(o.por_semana)} por semana)`).join(", ")}.</p>}
    </>
  );
}

// ---------- 7. Tu experiencia ----------
function Experience({ data, set, caps, onBack, onNext }: { data: OnboardingData; set: SetFn; caps: Caps | null; onBack: () => void; onNext: () => void }) {
  const best = (m: number[]) => caps?.mejores.find((b) => m.includes(b.metros));
  const hint = (m: number[], ej: string) => { const b = best(m); return b ? `Reloj: ${hms(b.segundos)}` : `p. ej. ${ej}`; };
  const mark = (k: keyof OnboardingData["marks"], v: string) => set("marks", { ...data.marks, [k]: v });
  return (
    <>
      <h2 className="h2 display">Experiencia</h2>
      <section className="card">
        <Field id="ob-years" label="Experiencia en carrera">
          <select id="ob-years" className="select" style={inputStyle} value={data.years} onChange={(e) => set("years", e.target.value)}>
            <option value="">—</option><option>Principiante</option><option>Menos de 1 año</option><option>1-2 años</option><option>3-5 años</option><option>Más de 5 años</option>
          </select>
        </Field>
        <Field id="ob-plan" label="Planificación previa">
          <select id="ob-plan" className="select" style={inputStyle} value={data.plan_before} onChange={(e) => set("plan_before", e.target.value)}>
            <option value="">—</option><option>Sin plan</option><option>Con planes de internet o de una app</option><option>Con un entrenador</option>
          </select>
        </Field>
      </section>
      <section className="card">
        <span className="label">Marcas personales</span>
        <span className="xs muted" style={{ marginTop: -8 }}>Mejor tiempo en competición y, si lo recuerdas, el año. Opcional.</span>
        <div className="grid2">
          <Field id="ob-5k" label="5K"><input id="ob-5k" className="input" style={inputStyle} value={data.marks.k5} onChange={(e) => mark("k5", e.target.value)} placeholder={hint([5000], "24:30")} /></Field>
          <Field id="ob-10k" label="10K"><input id="ob-10k" className="input" style={inputStyle} value={data.marks.k10} onChange={(e) => mark("k10", e.target.value)} placeholder={hint([10000], "50:00")} /></Field>
          <Field id="ob-half" label="Media maratón"><input id="ob-half" className="input" style={inputStyle} value={data.marks.half} onChange={(e) => mark("half", e.target.value)} placeholder={hint([21097, 21098], "1:50:00")} /></Field>
          <Field id="ob-mar" label="Maratón"><input id="ob-mar" className="input" style={inputStyle} value={data.marks.marathon} onChange={(e) => mark("marathon", e.target.value)} placeholder={hint([42195], "3:55:00")} /></Field>
        </div>
        <Field id="ob-other" label="Otros deportes y competiciones" hint="Incluye los anteriores a tu reloj actual.">
          <textarea id="ob-other" className="textarea" style={{ ...inputStyle, minHeight: 92 }} value={data.other_races} onChange={(e) => set("other_races", e.target.value)} placeholder="Fútbol 10 años; HYROX Málaga 2025 en 1:25; pádel dos veces por semana" />
        </Field>
      </section>
      <section className="card">
        <Field id="ob-inj" label="Lesiones o molestias">
          <textarea id="ob-inj" className="textarea" style={{ ...inputStyle, minHeight: 92 }} value={data.injuries} onChange={(e) => set("injuries", e.target.value)} placeholder="Actuales o anteriores (rodilla, gemelo, fascitis…)" />
        </Field>
        <Field id="ob-mot" label="Motivación y dificultades">
          <textarea id="ob-mot" className="textarea" style={{ ...inputStyle, minHeight: 92 }} value={data.motivation} onChange={(e) => set("motivation", e.target.value)} placeholder="Mejorar mi marca; me cuesta mantener la constancia" />
        </Field>
      </section>
      <Nav onBack={onBack} onNext={onNext} />
    </>
  );
}

// ---------- 8. Tu objetivo ----------
function Goal({ data, set, onBack, onNext }: { data: OnboardingData; set: SetFn; onBack: () => void; onNext: () => void }) {
  const ev = data.event;
  const setEv = (k: keyof OnboardingData["event"], v: string) => set("event", { ...ev, [k]: v });
  const valid = data.has_event ? !!ev.name.trim() && /^\d{4}-\d{2}-\d{2}$/.test(ev.date) && ev.date > todayYmd() : !!data.general_goal.trim();
  return (
    <>
      <h2 className="h2 display">Objetivo</h2>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className={`btn ${data.has_event ? "" : "secondary"}`} onClick={() => set("has_event", true)}>Competición</button>
        <button type="button" className={`btn ${data.has_event ? "secondary" : ""}`} onClick={() => set("has_event", false)}>Objetivo general</button>
      </div>
      {data.has_event ? (
        <section className="card">
          <Field id="ob-ev" label="Nombre"><input id="ob-ev" className="input" style={inputStyle} value={ev.name} onChange={(e) => setEv("name", e.target.value)} placeholder="10K de Huelva" /></Field>
          <div className="grid2">
            <Field id="ob-evd" label="Fecha"><input id="ob-evd" type="date" className="input" style={inputStyle} value={ev.date} onChange={(e) => setEv("date", e.target.value)} /></Field>
            <Field id="ob-evk" label="Distancia">
              <select id="ob-evk" className="select" style={inputStyle} value={ev.distance} onChange={(e) => setEv("distance", e.target.value)}>
                {DISTANCES.map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
          </div>
          <Field id="ob-evg" label="Resultado que buscas (opcional)">
            <input id="ob-evg" className="input" style={inputStyle} value={ev.goal} onChange={(e) => setEv("goal", e.target.value)} placeholder="Bajar de 50 minutos" />
          </Field>
          <div className="grid2">
            <Field id="ob-evp" label="Lugar (opcional)"><input id="ob-evp" className="input" style={inputStyle} value={ev.place} onChange={(e) => setEv("place", e.target.value)} placeholder="Huelva" /></Field>
            <Field id="ob-evs" label="Hora de salida"><input id="ob-evs" type="time" className="input" style={inputStyle} value={ev.start} onChange={(e) => setEv("start", e.target.value)} /></Field>
          </div>
        </section>
      ) : null}
      <section className="card">
        <Field id="ob-gen" label={data.has_event ? "Otros objetivos (opcional)" : "Objetivo"}>
          <textarea id="ob-gen" className="textarea" style={{ ...inputStyle, minHeight: 80 }} value={data.general_goal} onChange={(e) => set("general_goal", e.target.value)}
            placeholder={data.has_event ? "Preparar una media maratón después" : "Mejorar la forma física, correr 10 km, ganar constancia"} />
        </Field>
      </section>
      <p className="xs muted" style={{ margin: 0 }}>Podrás añadir más competiciones en Perfil → Próximos eventos.</p>
      <Nav onBack={onBack} onNext={onNext} disabled={!valid} />
    </>
  );
}

// ---------- 9. Listo ----------
type Phase = "save" | "coach" | "plan" | "done";
function Finish({ data, onBack }: { data: OnboardingData; onBack: () => void }) {
  const [phase, setPhase] = useState<Phase | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const started = useRef(false);

  const call = async (url: string, body?: unknown) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    return j;
  };

  const run = async (from: Phase = "save") => {
    setErr(null);
    const order: Phase[] = ["save", "coach", "plan"];
    try {
      for (const p of order.slice(order.indexOf(from))) {
        setPhase(p);
        if (p === "save") await call("/api/onboarding/finish", data);
        if (p === "coach") {
          // Si la IA falla, no bloquea: la valoración puede pedirse luego en el chat
          await call("/api/onboarding/coach").catch((e) => setWarn(`La valoración inicial no está disponible (${(e as Error).message}). Puedes pedirla más tarde en el chat.`));
        }
        if (p === "plan") {
          const today = todayYmd();
          const wd = (new Date(`${today}T12:00:00`).getDay() + 6) % 7; // 0 = lunes
          const monday = new Date(`${today}T12:00:00`); monday.setDate(monday.getDate() - wd);
          const ymd = (d: Date) => d.toLocaleDateString("sv-SE");
          if (wd <= 5) await call("/api/coach/plan", { week: ymd(monday), from: today });
          if (wd >= 4) { const next = new Date(monday); next.setDate(next.getDate() + 7); await call("/api/coach/plan", { week: ymd(next) }); }
        }
      }
      setPhase("done");
      try { localStorage.removeItem(STORE); } catch { /* nada */ }
    } catch (e) { setErr((e as Error).message); }
  };
  useEffect(() => { if (!started.current) { started.current = true; run(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const steps: [Phase, string][] = [["save", "Guardando tus datos"], ["coach", "Analizando tu historial"], ["plan", "Creando tu plan"]];
  const idx = phase ? ["save", "coach", "plan", "done"].indexOf(phase) : -1;
  return (
    <>
      <h2 className="h2 display">{phase === "done" ? `¡Listo, ${data.name.split(" ")[0]}!` : "Un momento…"}</h2>
      <section className="card" style={{ gap: 12 }}>
        {steps.map(([p, label], i) => (
          <div key={p} className="row small" style={{ gap: 10, opacity: i <= idx ? 1 : 0.45 }}>
            <span aria-hidden="true" style={{ width: 20, textAlign: "center" }}>{i < idx ? "✓" : i === idx && phase !== "done" ? "…" : "·"}</span>{label}
          </div>
        ))}
        {phase !== "done" && !err && <span className="xs muted">Puede tardar hasta un par de minutos. No cierres la app.</span>}
        {err && <><span className="error">{err}</span><button type="button" className="btn secondary" onClick={() => run(phase ?? "save")}>Reintentar</button></>}
        {warn && <span className="small">{warn}</span>}
      </section>
      {phase === "done" && (
        <>
          <p style={{ margin: 0, lineHeight: 1.55 }}>Tu valoración inicial está en el chat. Responde a sus preguntas para ajustar el plan.</p>
          <a className="btn" href="/entrenador">Ver mi valoración</a>
          <a className="btn secondary" href="/">Ir al inicio</a>
        </>
      )}
      {err && phase === "save" && <Nav onBack={onBack} onNext={() => run("save")} next="Reintentar" />}
    </>
  );
}
