import Link from "next/link";
import { sportColor } from "@/components/SportTile";
import { notFound } from "next/navigation";
import TabBar from "@/components/TabBar";
import BackButton from "@/components/BackButton";
import AnalyzeButton from "@/components/AnalyzeButton";
import ActivityMap from "@/components/ActivityMap";
import ActivityCharts from "@/components/ActivityCharts";
import { ensureStreams } from "@/lib/streams";
import { ZonesCard } from "@/components/ActivityCards";
import SplitsPanel from "@/components/SplitsPanel";
import { buildSteps } from "@/lib/laps";
import { planStepsFor } from "@/lib/queries";
import BoardUpload from "@/components/BoardUpload";
import BoardEditor from "@/components/BoardEditor";
import CopyButton from "@/components/CopyButton";
import { boardToText, fmtPeso, letter, normalizeParts } from "@/lib/board";
import { assignShoe } from "@/app/actions";
import { getBoard, getShoes, shoeFor, getCatalog, getCustomSports } from "@/lib/kvdata";
import { sportCatalog } from "@/lib/sports";
import { canonicalizeParts } from "@/lib/exercises";
import { IconBack } from "@/components/icons";
import { setSport, updateEffort } from "@/app/actions";
import { db } from "@/lib/db";
import { longDate, localTime } from "@/lib/dates";
import { clock, km, pace } from "@/lib/format";
import { SPORT_LABEL, type Activity } from "@/lib/types";

export const dynamic = "force-dynamic";

const FEELS = ["Muy mal", "Mal", "Normal", "Bien", "Muy bien"];

export default async function ActividadDetalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = await db().from("activities").select("*").eq("id", Number(id)).maybeSingle();
  if (!data) notFound();
  let a = data as Activity;
  const [streams, board, shoes, catalog, customSports] = await Promise.all([ensureStreams(a.id), getBoard(a.id), getShoes(), getCatalog(), getCustomSports()]);
  const steps = streams?.laps ? buildSteps(streams.laps, await planStepsFor(a).catch(() => null)) : null;
  const isGym = a.sport === "hybrid" || a.sport === "crossfit";
  const parts = canonicalizeParts(normalizeParts(board), catalog);
  if (streams && !a.splits) {
    const { data: fresh } = await db().from("activities").select("*").eq("id", a.id).maybeSingle();
    if (fresh) a = fresh as Activity;
  }
  const isRun = a.sport === "running" || a.sport === "hybrid";
  const stats: [string, string][] = [];
  if (a.distance_m) stats.push(["Distancia", `${km(a.distance_m, 2)} km`]);
  if (a.duration_s) stats.push([a.elapsed_s && a.elapsed_s - a.duration_s > 120 ? "Tiempo en marcha" : "Tiempo", clock(a.duration_s)]);
  if (a.elapsed_s && a.duration_s && a.elapsed_s - a.duration_s > 120) stats.push(["Tiempo total", clock(a.elapsed_s)]);
  if ((isRun || a.sport === "caminar") && a.avg_speed) stats.push(["Ritmo medio", `${pace(a.avg_speed)} /km`]);
  if (a.sport === "ciclismo" && a.avg_speed) stats.push(["Velocidad media", `${(a.avg_speed * 3.6).toFixed(1).replace(".", ",")} km/h`]);
  if (a.sport === "natacion" && a.avg_speed) { const s100 = Math.round(100 / a.avg_speed); stats.push(["Ritmo medio", `${Math.floor(s100 / 60)}:${String(s100 % 60).padStart(2, "0")} /100 m`]); }
  if (a.avg_hr) stats.push(["FC media", String(a.avg_hr)]);
  if (a.max_hr) stats.push(["FC máx", String(a.max_hr)]);
  if (a.cadence) stats.push(["Cadencia", `${Math.round(a.cadence)} ppm`]);
  if (a.elevation_gain) stats.push(["Desnivel", `+${Math.round(a.elevation_gain)} m`]);
  if (a.calories) stats.push(["Calorías", String(Math.round(a.calories))]);
  if (a.training_effect) stats.push(["Efecto aeróbico", Number(a.training_effect).toFixed(1).replace(".", ",")]);
  const an = a.analysis;

  return (
    <>
      <main className="screen">
        <header className="between">
          <BackButton fallback="/actividades" />
        </header>
        <div className="stack" style={{ gap: 6, marginTop: -4 }}>
          <span className="label" style={{ color: sportColor(a.sport) }}>
            {[a.name && a.name !== SPORT_LABEL[a.sport] ? a.name : null, `${longDate(a.local_date)} · ${localTime(a.start_time)}`].filter(Boolean).join(" · ")}
          </span>
          <h1 className="h1 display">{SPORT_LABEL[a.sport] ?? a.name ?? "Actividad"}</h1>
        </div>

        {streams && streams.track.length > 5 && <ActivityMap track={streams.track} />}

        {stats.length > 0 && (() => {
          // La cifra grande: la distancia si es de ir de un sitio a otro; si no (hybrid, fuerza…), el tiempo
          const hi = ["running", "ciclismo", "caminar", "natacion"].includes(a.sport) ? 0 : Math.max(0, stats.findIndex(([l]) => l.startsWith("Tiempo")));
          const hero = stats[hi], rest = stats.filter((_, i) => i !== hi);
          return (
          <section className="stack" style={{ gap: 10 }}>
            <div className="stack" style={{ gap: 10 }}>
              <span className="num-hero" style={{ color: "var(--accent)" }}>{hero[1]}</span>
              <span className="xs muted">{hero[0].toLowerCase()}</span>
            </div>
            {rest.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 20 }}>
                {rest.map(([label, value]) => (
                  <div key={label} className="between" style={{ padding: "9px 0", borderBottom: "1px solid var(--border)", alignItems: "baseline", gap: 6 }}>
                    <span className="small muted">{label}</span>
                    <b className="val" style={{ textAlign: "right" }}>{value}</b>
                  </div>
                ))}
              </div>
            )}
          </section>
          );
        })()}

        {an ? (
          <section className="coach" style={{ gap: 14 }}>
            <div className="row" style={{ gap: 8 }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: "var(--coach-acc)" }} />
              <span className="small" style={{ fontWeight: 700, color: "var(--coach-muted)" }}>Tu entrenador</span>
            </div>
            {an.resumen && <p className="h4" style={{ color: "var(--coach-ink)" }}>{an.resumen}</p>}
            {an.ejecucion && <Block label="Frente al plan" color="var(--coach-acc)" text={an.ejecucion} />}
            {an.claves && an.claves.length > 0 && (
              <div className="stack" style={{ gap: 6 }}>
                <span className="label" style={{ color: "var(--coach-acc)" }}>Claves</span>
                <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
                  {an.claves.map((c, i) => <li key={i} className="body" style={{ color: "var(--coach-ink)" }}>{c}</li>)}
                </ul>
              </div>
            )}
            {an.bien && <Block label="Bien" color="#8FE3C8" text={an.bien} />}
            {an.mejorar && <Block label="A mejorar" color="#FFB48A" text={an.mejorar} />}
            {an.por_que && <Block label="Por qué importa" color="var(--coach-acc)" text={an.por_que} />}
            {an.proximo && <Block label="Para los próximos entrenos" color="var(--coach-acc)" text={an.proximo} />}
            {an.aprendido && <span className="xs" style={{ color: "var(--coach-muted)" }}>Apuntado sobre ti: {an.aprendido}</span>}
          </section>
        ) : isGym && !board ? (
          <section className="coach" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 8 }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: "var(--coach-acc)" }} />
              <span className="small" style={{ fontWeight: 700, color: "var(--coach-muted)" }}>Tu entrenador</span>
            </div>
            <p className="h4" style={{ color: "var(--coach-ink)" }}>¡Entreno hecho! Falta la pizarra para el análisis.</p>
            <a href="#pizarra" className="small" style={{ color: "var(--coach-acc)", fontWeight: 700 }}>Añadir pizarra</a>
          </section>
        ) : (
          <AnalyzeButton id={a.id} />
        )}

        <section className="stack-md" style={{ gap: 12, marginTop: 10 }}>
          <h2 className="h2 display">Esfuerzo</h2>
          <div className="between" style={{ alignItems: "flex-end" }}>
            <div className="stack" style={{ gap: 0 }}>
              <span className="xs muted">Tu sensación</span>
              <span className="num-lg">{a.rpe ?? "—"}{a.feel && <span className="unit" style={{ marginLeft: 8 }}>· {a.feel}</span>}</span>
            </div>
            <div className="stack" style={{ gap: 0, alignItems: "flex-end" }}>
              <span className="xs muted">Según tus datos</span>
              <span className="num-lg" style={{ color: "var(--accent)" }}>{an?.rpe_estimado ?? "—"}</span>
            </div>
          </div>
          <EffortScale felt={a.rpe ?? null} data={an?.rpe_estimado ?? null} />
          {an?.rpe_motivo && <span className="small" style={{ color: "var(--body)" }}>{an.rpe_motivo}</span>}
          {a.rpe != null && an?.rpe_estimado != null && <EffortGap felt={a.rpe} data={an.rpe_estimado} />}
          <details>
            <summary className="link-btn" style={{ listStyle: "none" }}>Editar</summary>
            <form action={updateEffort} className="stack-md" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={a.id} />
              <div className="field">
                <label htmlFor="rpe">Esfuerzo (1 = muy fácil, 10 = máximo)</label>
                <select id="rpe" name="rpe" className="select" defaultValue={a.rpe ?? ""}>
                  <option value="">—</option>
                  {Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="feel">Sensaciones</label>
                <select id="feel" name="feel" className="select" defaultValue={a.feel ?? ""}>
                  <option value="">—</option>
                  {FEELS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="note">Nota para el entrenador</label>
                <textarea id="note" name="note" className="textarea" defaultValue={a.user_note ?? ""} placeholder="Molestias, cómo te has notado, qué ha pasado…" />
              </div>
              <button className="btn">Guardar</button>
            </form>
          </details>
        </section>

        {isGym && (
          <section className="card" id="pizarra" style={{ scrollMarginTop: "calc(env(safe-area-inset-top) + 20px)" }}>
            <div className="between">
              <h2 className="h3 display">Pizarra</h2>
              {board && <CopyButton text={boardToText(parts, board.notas)} />}
            </div>
            {board ? (
              <>
                {board.thumb && (
                  <details>
                    <summary className="xs muted" style={{ cursor: "pointer" }}>Ver foto</summary>
                    <img src={board.thumb} alt="Foto de la pizarra" style={{ width: "100%", borderRadius: 12, marginTop: 8 }} />
                  </details>
                )}
                {parts.map((p, pi) => (
                  <div key={pi} className="stack" style={{ gap: 4 }}>
                    {p.nombre && <span className="label" style={{ color: "var(--hybrid-ink)" }}>{p.nombre}</span>}
                    {p.grupos.map((g, gi) => (
                      <div key={gi} className="row small" style={{ alignItems: "flex-start", gap: 10, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                        {(p.grupos.length > 1 || g.lineas.length > 1) && <b style={{ width: 16, flex: "none" }}>{letter(gi)})</b>}
                        <div className="stack" style={{ gap: 3, flex: 1 }}>
                          {g.lineas.map((l, li) => (
                            <div key={li} className="between" style={{ gap: 8 }}>
                              <span>{l.ejercicio}</span>
                              <span style={{ fontWeight: 600, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{[[l.cantidad, l.unidad].filter(Boolean).join(" "), fmtPeso(l.peso)].filter(Boolean).join(" · ")}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
                {board.carrera_total_m ? <span className="xs muted">Carrera: {(board.carrera_total_m / 1000).toFixed(1).replace(".", ",")} km</span> : null}
                {board.notas && <p className="body small">{board.notas}</p>}
                <details>
                  <summary className="link-btn" style={{ listStyle: "none" }}>Editar</summary>
                  <BoardEditor id={a.id} initial={parts} notas={board.notas} catalog={catalog} />
                </details>
                <BoardUpload id={a.id} hasBoard catalog={catalog} />
              </>
            ) : (
              <>
                <p className="body small">El análisis se prepara al guardar la pizarra.</p>
                <BoardUpload id={a.id} hasBoard={false} catalog={catalog} />
                <details>
                  <summary className="link-btn" style={{ listStyle: "none" }}>Escribir a mano</summary>
                  <BoardEditor id={a.id} catalog={catalog} />
                </details>
                {!an && <AnalyzeButton id={a.id} label="Analizar sin pizarra" subtle />}
              </>
            )}
          </section>
        )}

        {streams && (
          <ActivityCharts
            series={streams.series}
            canDistance={isRun && streams.series.d.some((d) => d != null && d > 0)}
            avg={{ pace: isRun && a.avg_speed ? 1000 / a.avg_speed : null, hr: a.avg_hr, cad: a.cadence }}
          />
        )}

        {streams?.zones && streams.zones.seconds.some((x) => x > 0) && <ZonesCard zones={streams.zones} />}

        {(isRun || isGym) && <SplitsPanel splits={a.splits} steps={steps} manual={streams?.laps?.source === "manual"} />}


        {(a.sport === "running" || a.sport === "fuerza" || isGym) && (
          <form action={assignShoe} className="card tight" style={{ flexDirection: "row", alignItems: "center" }}>
            <input type="hidden" name="id" value={a.id} />
            <label htmlFor="shoe" className="small" style={{ fontWeight: 600, flex: "none" }}>Zapatillas</label>
            <select key={shoes.assign[String(a.id)] ?? ""} id="shoe" name="shoe" className="select" defaultValue={shoes.assign[String(a.id)] ?? ""} style={{ padding: "8px 10px", fontSize: 16 }}>
              <option value="">{shoeFor({ ...shoes, assign: {} }, a)?.name ? `Automática (${shoeFor({ ...shoes, assign: {} }, a)!.name})` : "Ninguna"}</option>
              {shoes.shoes.filter((x) => !x.retired).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <button className="btn small secondary">OK</button>
          </form>
        )}

        <details className="card tight">
          <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Cambiar tipo ({SPORT_LABEL[a.sport]})</summary>
          <form action={setSport} className="row" style={{ marginTop: 10 }}>
            <input type="hidden" name="id" value={a.id} />
            <label htmlFor="sport" className="sr-only">Tipo de actividad</label>
            <select id="sport" name="sport" className="select" defaultValue={a.sport}>
              {sportCatalog(customSports).map((sp) => <option key={sp.key} value={sp.key}>{sp.label}</option>)}
            </select>
            <button className="btn small">Guardar</button>
          </form>
        </details>
        {an && <AnalyzeButton id={a.id} label="Volver a analizar" />}
      </main>
      <TabBar />
    </>
  );
}


function Block({ label, color, text }: { label: string; color: string; text: string }) {
  return (
    <div className="stack" style={{ gap: 3 }}>
      <span className="label" style={{ color }}>{label}</span>
      <p className="body">{text}</p>
    </div>
  );
}

/** Escala del 1 al 10 con su nota y la de sus datos; el hueco entre las dos, en amarillo. */
function EffortScale({ felt, data }: { felt: number | null; data: number | null }) {
  if (felt == null && data == null) return null;
  const lo = Math.min(felt ?? data!, data ?? felt!), hi = Math.max(felt ?? data!, data ?? felt!);
  return (
    <div className="stack" style={{ gap: 6 }} aria-hidden="true">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))", gap: 3 }}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <span key={n} style={{ height: 12, borderRadius: 3, background: n === data ? "var(--accent)" : n === felt ? "var(--ink)" : n > lo && n < hi ? "var(--yellow)" : "var(--track)" }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))", gap: 3, textAlign: "center" }}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <span key={n} className="xs" style={{ fontWeight: n === felt || n === data ? 800 : 500, color: n === data ? "var(--accent-ink)" : n === felt ? "var(--ink)" : "var(--muted)" }}>{n}</span>
        ))}
      </div>
    </div>
  );
}

/** Compara lo que ha sentido con lo que dicen sus datos. */
function EffortGap({ felt, data }: { felt: number; data: number }) {
  const d = felt - data;
  const pts = (n: number) => `${n} punto${n === 1 ? "" : "s"}`;
  if (Math.abs(d) <= 1) return <span className="small muted">Tus sensaciones cuadran con tus datos.</span>;
  const text = d < 0
    ? `Te ha parecido ${pts(-d)} más fácil de lo que indican tus datos.`
    : `Te ha costado ${pts(d)} más de lo que indican tus datos. Puede deberse al descanso, al calor o a la carga de los días anteriores.`;
  return (
    <div className="inset" style={{ gap: 4 }}>
      <b className="small">Tus sensaciones y tus datos no coinciden</b>
      <span className="small" style={{ color: "var(--body)" }}>{text}</span>
    </div>
  );
}
