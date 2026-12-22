import Link from "next/link";
import { after } from "next/server";
import TabBar from "@/components/TabBar";
import ThemeToggle from "@/components/ThemeToggle";
import { IconBack, IconNext } from "@/components/icons";
import { saveAthleteData, addEvent, deleteEvent, updateEventDetails, addShoe, toggleShoeRetired, setShoeUses, saveStrength, pauseSport, addExercise, deleteExercise } from "@/app/actions";
import NotificationsToggle from "@/components/NotificationsToggle";
import { claudeMonthlyLimit, claudeSpendThisMonth } from "@/lib/ai";
import { getShoes, shoeKms, getAthlete, getEvents, ageOn, pickNextEvent, getCatalog, getWeekTemplate, getCustomSports, getStrengthPrefs, getPauses } from "@/lib/kvdata";
import { GROUP_LABEL } from "@/lib/exercises";
import { sportCatalog, sportColor } from "@/lib/sports";
import { shoeUses, shoeUsesLabel } from "@/lib/shoe-types";
import ShoeUses from "@/components/ShoeUses";
import { MATERIALS } from "@/lib/strength";
import { SPORT_LABEL } from "@/lib/types";
import WeekTemplateEditor from "@/components/WeekTemplateEditor";
import SportsEditor from "@/components/SportsEditor";
import { intervalsEnabled } from "@/lib/intervals";
import { daysBetween, dayMonth } from "@/lib/dates";
import { kvGet } from "@/lib/db";
import { syncGarminHr } from "@/lib/streams";
import { usingIntervals } from "@/lib/intervals-source";
import { getProfile } from "@/lib/queries";
import { localTime, shortDate, localDate } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Perfil() {
  // FC máx., reposo y umbral desde Garmin (como mucho una vez al día), sin hacer esperar a la pantalla
  after(() => syncGarminHr().catch(() => false));
  const watchOn = intervalsEnabled();
  const hasClaude = !!process.env.ANTHROPIC_API_KEY?.trim();
  const [p, last, shoes, athlete, events, catalog, weekTpl, customSports, watchErr, claudeSpent, strength, allPauses] = await Promise.all([
    getProfile(), kvGet<{ at: string; result?: { errores?: string[] } }>("last_sync"), getShoes(), getAthlete(), getEvents(), getCatalog(),
    getWeekTemplate(), getCustomSports(),
    watchOn ? kvGet<{ at: string; error: string }>("intervals_last_error") : Promise.resolve(null),
    hasClaude ? claudeSpendThisMonth().catch(() => 0) : Promise.resolve(0),
    getStrengthPrefs(), getPauses(),
  ]);
  const sports = sportCatalog(customSports);
  const today = localDate();
  const pauses = allPauses.filter((x) => x.hasta >= today);
  const age = ageOn(athlete.birth_date, today);
  const upcoming = events.filter((e) => e.date >= today);
  const past = events.filter((e) => e.date < today).reverse();
  const next = pickNextEvent(events, today);
  const kms = await shoeKms(shoes);
  const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase() === "claude" ? "Claude" : "Gemini";
  return (
    <>
      <main className="screen">
        <header className="row" style={{ gap: 8 }}>
          <Link href="/" className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Volver"><IconBack /></Link>
          <h1 className="h1 display">Perfil y ajustes</h1>
        </header>

        <form action={saveAthleteData} className="card">
          <h2 className="h3 display">Tus datos</h2>
          <div className="field">
            <label htmlFor="name">Nombre</label>
            <input id="name" name="name" className="input" defaultValue={p.name ?? ""} autoComplete="given-name" />
          </div>
          <div className="grid2">
            <div className="field">
              <label htmlFor="birth_date">Fecha de nacimiento</label>
              <input id="birth_date" name="birth_date" type="date" className="input" defaultValue={athlete.birth_date ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="sex">Sexo</label>
              <select id="sex" name="sex" className="select" defaultValue={athlete.sex ?? ""}>
                <option value="">—</option><option>Hombre</option><option>Mujer</option>
              </select>
            </div>
          </div>
          {age != null && <span className="xs muted" style={{ marginTop: -6 }}>Edad: {age} años</span>}
          <div className="grid3">
            <div className="field">
              <label htmlFor="weight_kg">Peso (kg)</label>
              <input id="weight_kg" name="weight_kg" inputMode="decimal" className="input" defaultValue={athlete.weight_kg ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="height_cm">Altura (cm)</label>
              <input id="height_cm" name="height_cm" inputMode="numeric" className="input" defaultValue={athlete.height_cm ?? ""} />
            </div>
            {!athlete.garmin_at && (
              <div className="field">
                <label htmlFor="max_hr">FC máx.</label>
                <input id="max_hr" name="max_hr" inputMode="numeric" className="input" defaultValue={athlete.max_hr ?? ""} />
              </div>
            )}
          </div>
          <div className="field">
            <label htmlFor="home">Dónde entrenas</label>
            <input id="home" name="home" className="input" defaultValue={athlete.home?.name ?? ""} placeholder="Tu pueblo o ciudad (para el tiempo)" />
          </div>
          {athlete.garmin_at && (
            <div className="inset" style={{ gap: 4 }}>
              <div className="between"><span className="label">{usingIntervals() ? "De tu reloj" : "De Garmin"}</span></div>
              <div className="small" style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", fontVariantNumeric: "tabular-nums" }}>
                {athlete.max_hr && <span>FC máx. <b>{athlete.max_hr}</b></span>}
                {athlete.rest_hr && <span>Reposo <b>{athlete.rest_hr}</b></span>}
                {athlete.lthr && <span>Umbral <b>{athlete.lthr}</b></span>}
              </div>
              {athlete.zones_method && <span className="xs muted">Zonas por {athlete.zones_method}</span>}
            </div>
          )}
          <button className="btn">Guardar datos</button>
          <Link href="/perfil/sobre-ti" className="between" style={{ borderTop: "1px solid var(--border)", paddingTop: 12, color: "var(--ink)", textDecoration: "none" }}>
            <span style={{ fontWeight: 600 }}>Sobre ti</span><IconNext />
          </Link>
        </form>

        <Link href="/perfil/estadisticas" className="card between" style={{ flexDirection: "row", alignItems: "center", color: "var(--ink)" }}>
          <span className="stack" style={{ gap: 2 }}><b className="h3">Mis estadísticas</b><span className="small muted">Kilómetros, mejores marcas y más</span></span>
          <IconNext />
        </Link>

        <section className="card">
          <div className="stack" style={{ gap: 2 }}>
            <h2 className="h3 display">Tu semana tipo</h2>
            <span className="xs muted">Base para la planificación semanal.</span>
          </div>
          <div className="small" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4, marginTop: 4 }}>
            {weekTpl.days.map((d, i) => {
              const s = d.filter((x) => x.sport !== "descanso");
              return (
                <div key={i} className="stack" style={{ gap: 3, alignItems: "center" }}>
                  <span className="xs muted">{"LMXJVSD"[i]}</span>
                  {s.length ? s.map((x, j) => <i key={j} title={SPORT_LABEL[x.sport]} style={{ width: "100%", height: 6, borderRadius: 3, background: sportColor(x.sport) }} />) : <i style={{ width: "100%", height: 6, borderRadius: 3, background: "var(--track)" }} />}
                </div>
              );
            })}
          </div>
          <details>
            <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Editar</summary>
            <WeekTemplateEditor initial={weekTpl} sports={sports} />
          </details>
          {pauses.map((x) => (
            <form key={x.sport} action={pauseSport} className="between small">
              <input type="hidden" name="sport" value={x.sport} />
              <span><b>{SPORT_LABEL[x.sport] ?? sports.find((s) => s.key === x.sport)?.label ?? x.sport}</b> <span className="muted">en pausa hasta el {dayMonth(x.hasta)}</span></span>
              <button className="link-btn" style={{ color: "var(--muted)" }}>Reanudar</button>
            </form>
          ))}
          <details>
            <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Pausar un deporte</summary>
            <form action={pauseSport} className="stack-md" style={{ gap: 10, marginTop: 10 }}>
              <div className="grid-2">
                <div className="field"><label htmlFor="pa_sport">Deporte</label>
                  <select id="pa_sport" name="sport" className="select" defaultValue="hybrid">{sports.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></div>
                <div className="field"><label htmlFor="pa_hasta">Hasta (incluido)</label><input id="pa_hasta" name="hasta" type="date" min={today} required className="input" /></div>
              </div>
              <span className="xs muted">Se quitan del plan las sesiones pendientes de esas fechas.</span>
              <button className="btn secondary small" style={{ alignSelf: "flex-start" }}>Pausar</button>
            </form>
          </details>
        </section>

        <section className="card">
          <div className="stack" style={{ gap: 2 }}>
            <h2 className="h3 display">Fuerza y movilidad</h2>
            <span className="xs muted">Sesiones diseñadas por tu entrenador, con sus ejercicios.</span>
          </div>
          <form key={`${strength.sesiones}-${strength.material.join()}`} action={saveStrength} className="stack-md" style={{ gap: 12 }}>
            <div className="field"><label htmlFor="st_n">Sesiones por semana</label>
              <select id="st_n" name="sesiones" className="select" defaultValue={String(strength.sesiones)}>
                <option value="auto">Según la semana</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="0">Ninguna</option>
              </select></div>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="small" style={{ marginBottom: 6, fontWeight: 600 }}>Material disponible</legend>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {MATERIALS.map((m) => (
                  <label key={m.key} className="pill use" htmlFor={`mat_${m.key}`}>
                    <input id={`mat_${m.key}`} type="checkbox" name="material" value={m.key} defaultChecked={strength.material.includes(m.key)} className="sr-only" />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <button className="btn secondary small" style={{ alignSelf: "flex-start" }}>Guardar</button>
          </form>
        </section>

        <section className="card">
          <h2 className="h3 display">Próximos eventos</h2>
          {upcoming.length === 0 && <p className="body small">No tienes ninguna carrera apuntada.</p>}
          {upcoming.map((e) => {
            const days = daysBetween(today, e.date);
            return (
              <div key={e.id} className="row" style={{ alignItems: "flex-start", borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <div className="stack" style={{ alignItems: "center", width: 46, flex: "none", gap: 0 }}>
                  <b className="num-md">{Number(e.date.slice(8))}</b>
                  <span className="xs muted">{dayMonth(e.date).split(" ")[1]} {e.date.slice(2, 4)}</span>
                </div>
                <div className="stack" style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <span className="session-title">{e.name} {next?.id === e.id && <span className="chip" style={{ marginLeft: 4, verticalAlign: "middle" }}>Objetivo principal</span>}</span>
                  <span className="small muted">{e.distance} · prioridad {e.priority} · {days === 0 ? "¡hoy!" : `en ${days} días`}</span>
                  {e.goal && <span className="small">{e.goal}</span>}
                  {(e.place || e.start) && <span className="xs muted">{[e.place, e.start && `salida ${e.start}`].filter(Boolean).join(" · ")}</span>}
                  <details>
                    <summary className="xs" style={{ cursor: "pointer", fontWeight: 600, color: "var(--accent-ink)" }}>Editar detalles</summary>
                    <form action={updateEventDetails} className="stack-md" style={{ marginTop: 8 }}>
                      <input type="hidden" name="id" value={e.id} />
                      <div className="field"><label htmlFor={`g_${e.id}`}>Objetivo</label><input id={`g_${e.id}`} name="goal" className="input" defaultValue={e.goal ?? ""} placeholder="Bajar de 50 minutos" /></div>
                      <div className="grid2">
                        <div className="field"><label htmlFor={`pl_${e.id}`}>Lugar</label><input id={`pl_${e.id}`} name="place" className="input" defaultValue={e.place ?? ""} placeholder="Madrid" /></div>
                        <div className="field"><label htmlFor={`st_${e.id}`}>Hora de salida</label><input id={`st_${e.id}`} name="start" type="time" className="input" defaultValue={e.start ?? ""} /></div>
                      </div>
                      <button className="btn">Guardar</button>
                    </form>
                  </details>
                </div>
                <form action={deleteEvent}>
                  <input type="hidden" name="id" value={e.id} />
                  <button className="link-btn" aria-label={`Quitar ${e.name}`} style={{ color: "var(--muted)" }}>Quitar</button>
                </form>
              </div>
            );
          })}
          <details>
            <summary className="link-btn" style={{ listStyle: "none" }}>+ Añadir evento</summary>
            <form action={addEvent} className="stack-md" style={{ marginTop: 10 }}>
              <div className="field"><label htmlFor="ev_name">Nombre</label><input id="ev_name" name="name" className="input" required placeholder="10K de Huelva" /></div>
              <div className="grid2">
                <div className="field"><label htmlFor="ev_date">Fecha</label><input id="ev_date" name="date" type="date" className="input" required /></div>
                <div className="field">
                  <label htmlFor="ev_dist">Distancia</label>
                  <select id="ev_dist" name="distance" className="select" defaultValue="10K">
                    {["5K", "10K", "15K", "Media maratón", "Maratón", "Trail", "HYROX", "Cross", "Otra"].map((d) => <option key={d}>{d}</option>)}
                  </select>
                </div>
              </div>
              <div className="field"><label htmlFor="ev_goal">Objetivo (opcional)</label><input id="ev_goal" name="goal" className="input" placeholder="Bajar de 50 minutos" /></div>
              <div className="grid2">
                <div className="field"><label htmlFor="ev_place">Lugar (opcional)</label><input id="ev_place" name="place" className="input" placeholder="Huelva" /></div>
                <div className="field"><label htmlFor="ev_start">Hora de salida</label><input id="ev_start" name="start" type="time" className="input" /></div>
              </div>
              <div className="field">
                <label htmlFor="ev_pr">Prioridad</label>
                <select id="ev_pr" name="priority" className="select" defaultValue="A">
                  <option value="A">A · carrera objetivo (el plan se prepara para ella)</option>
                  <option value="B">B · importante, pero no la principal</option>
                  <option value="C">C · para pasarlo bien / entreno</option>
                </select>
              </div>
              <button className="btn">Añadir</button>
            </form>
          </details>
          {past.length > 0 && (
            <details>
              <summary className="small muted" style={{ cursor: "pointer" }}>Eventos pasados ({past.length})</summary>
              {past.map((e) => <div key={e.id} className="small" style={{ padding: "6px 0" }}>{e.date.split("-").reverse().join("/")} · {e.name}</div>)}
            </details>
          )}
        </section>

        <section className="card">
          <h2 className="h3 display">Deportes</h2>
          <details>
            <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Ver lista</summary>
            <SportsEditor sports={sports} />
          </details>
        </section>

        <section className="card">
          <h2 className="h3 display">Ejercicios</h2>
          <details>
            <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Ver lista</summary>
            {(["maquinas", "peso", "sin_peso", "propios"] as const).map((g) => {
              const xs = catalog.filter((x) => x.grupo === g);
              if (!xs.length) return null;
              return (
                <div key={g} className="stack" style={{ gap: 0, marginTop: 10 }}>
                  <span className="label">{GROUP_LABEL[g]}</span>
                  {xs.map((x) => (
                    <div key={x.corto} className="between small" style={{ padding: "7px 0", borderTop: "1px solid var(--border)", gap: 8 }}>
                      <span><b>{x.corto}</b>{x.nombre !== x.corto && <span className="muted"> · {x.nombre}</span>}</span>
                      <span className="row xs muted" style={{ gap: 10, flex: "none" }}>
                        {x.unidad}{x.peso ? " · kg" : ""}
                        {x.custom && (
                          <form action={deleteExercise}><input type="hidden" name="corto" value={x.corto} /><button className="link-btn" style={{ color: "var(--danger)" }} aria-label={`Quitar ${x.corto}`}>Quitar</button></form>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
            <details style={{ marginTop: 12 }}>
              <summary className="link-btn" style={{ listStyle: "none" }}>+ Añadir ejercicio</summary>
              <form action={addExercise} className="stack-md" style={{ marginTop: 10 }}>
                <div className="grid2">
                  <div className="field"><label htmlFor="ex_corto">Como en la pizarra</label><input id="ex_corto" name="corto" className="input" required maxLength={30} placeholder="HSPU" /></div>
                  <div className="field"><label htmlFor="ex_nombre">Nombre completo</label><input id="ex_nombre" name="nombre" className="input" maxLength={60} placeholder="Handstand Push Up" /></div>
                </div>
                <div className="grid2" style={{ alignItems: "end" }}>
                  <div className="field">
                    <label htmlFor="ex_unidad">Unidad</label>
                    <select id="ex_unidad" name="unidad" className="select" defaultValue="reps">
                      {["reps", "m", "km", "cal", "seg", "min"].map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                  <label className="row small" style={{ gap: 8, paddingBottom: 12 }}><input type="checkbox" name="peso" /> Lleva peso</label>
                </div>
                <button className="btn">Añadir</button>
              </form>
            </details>
          </details>
        </section>

        <section className="card">
          <h2 className="h3 display">Zapatillas</h2>
          <details>
            <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Ver lista</summary>
            <div className="stack" style={{ gap: 10, marginTop: 8 }}>
          <div className="stack" style={{ gap: 0 }}>
            {shoes.shoes.filter((x) => !x.retired).map((x) => {
              const k = Math.round(kms.get(x.id) || 0);
              const pct = Math.min(100, (k / 700) * 100);
              return (
                <details key={x.id} style={{ borderTop: "1px solid var(--border)", padding: "10px 0" }}>
                  <summary style={{ listStyle: "none", cursor: "pointer" }}>
                    <div className="between">
                      <span className="stack" style={{ gap: 1 }}><span className="small" style={{ fontWeight: 600 }}>{x.name}</span><span className="xs muted">{shoeUsesLabel(x) ?? "Sin uso indicado"}</span></span>
                      <span className="small" style={{ fontVariantNumeric: "tabular-nums" }}><b>{k}</b> km</span>
                    </div>
                    <div className="progress" style={{ marginTop: 6 }}><div style={{ width: `${pct}%`, background: k >= 700 ? "var(--danger)" : k >= 550 ? "#D99A06" : "var(--accent)" }} /></div>
                    {k >= 550 && <span className="xs muted">{k >= 700 ? "Toca cambiarlas" : "Ve pensando en unas nuevas"}</span>}
                  </summary>
                  <form key={`${x.id}-${shoeUses(x).join()}`} action={setShoeUses} className="stack-md" style={{ gap: 12, marginTop: 12 }}>
                    <input type="hidden" name="id" value={x.id} />
                    <ShoeUses id={`uso_${x.id}`} value={shoeUses(x)} />
                    <button className="btn secondary small" style={{ alignSelf: "flex-start" }}>Guardar usos</button>
                  </form>
                  <form action={toggleShoeRetired} style={{ marginTop: 8 }}>
                    <input type="hidden" name="id" value={x.id} />
                    <button className="link-btn" style={{ color: "var(--muted)" }}>Retirar estas zapatillas</button>
                  </form>
                </details>
              );
            })}
          </div>
          {shoes.shoes.some((x) => x.retired) && (
            <details>
              <summary className="small muted" style={{ cursor: "pointer" }}>Retiradas ({shoes.shoes.filter((x) => x.retired).length})</summary>
              {shoes.shoes.filter((x) => x.retired).map((x) => (
                <form key={x.id} action={toggleShoeRetired} className="between small" style={{ padding: "6px 0" }}>
                  <input type="hidden" name="id" value={x.id} />
                  <span className="muted">{x.name} · {Math.round(kms.get(x.id) || 0)} km</span>
                  <button className="link-btn">Recuperar</button>
                </form>
              ))}
            </details>
          )}
          <details>
            <summary className="link-btn" style={{ listStyle: "none" }}>+ Añadir zapatillas</summary>
            <form action={addShoe} className="stack-md" style={{ marginTop: 10 }}>
              <div className="field"><label htmlFor="shoe_name">Nombre</label><input id="shoe_name" name="name" className="input" required /></div>
              <div className="field"><span className="small" style={{ fontWeight: 600 }}>Usos (puedes marcar varios)</span><ShoeUses id="shoe_uso" /></div>
              <div className="grid2">
                <div className="field"><label htmlFor="shoe_km">Km que ya tienen</label><input id="shoe_km" name="start_km" type="number" min="0" className="input" defaultValue="0" /></div>
                <div className="field"><label htmlFor="shoe_since">Desde</label><input id="shoe_since" name="since" type="date" className="input" /></div>
              </div>
              <button className="btn">Añadir</button>
            </form>
          </details>
            </div>
          </details>
        </section>

        <section className="card">
          <h2 className="h3 display">Ajustes</h2>
          <NotificationsToggle />
          <div className="between"><span className="body">Recuperación y carga</span><Link href="/recuperacion" className="small" style={{ fontWeight: 600 }}>Ver</Link></div>
          <div className="between"><span className="body">Modo oscuro</span><ThemeToggle /></div>
          <div className="stack" style={{ gap: 2 }}>
            <div className="between"><span className="body">Entrenos al reloj</span><span className="small" style={{ color: watchOn ? "var(--ok)" : "var(--muted)", fontWeight: 600 }}>{watchOn ? "Conectado (Intervals.icu)" : "Sin conectar"}</span></div>
            {watchErr && Date.now() - new Date(watchErr.at).getTime() < 2 * 864e5 && <span className="xs error">Último error: {watchErr.error}</span>}
          </div>
          <div className="between"><span className="body">IA del entrenador</span><span className="small muted">{provider}{hasClaude && provider === "Gemini" ? " (Claude de reserva)" : ""}</span></div>
          {hasClaude && (
            <div className="stack" style={{ gap: 6 }}>
              <div className="between">
                <span className="small">Gasto en Claude este mes</span>
                <span className="small" style={{ fontVariantNumeric: "tabular-nums" }}><b>{claudeSpent.toFixed(2).replace(".", ",")} $</b> <span className="muted">de {claudeMonthlyLimit().toFixed(2).replace(".", ",")} $</span></span>
              </div>
              <div className="progress"><div style={{ width: `${Math.min(100, (claudeSpent / claudeMonthlyLimit()) * 100)}%` }} /></div>
              <span className="xs muted">Al llegar al tope, RUNiA deja de usar Claude hasta el mes siguiente.</span>
            </div>
          )}
          <div className="between">
            <span className="body">Última sincronización</span>
            <span className="small muted">{last ? `${shortDate(localDate(last.at))}, ${localTime(last.at)}` : "Nunca"}</span>
          </div>
          {last?.result?.errores?.length ? (
            <details><summary className="small error" style={{ cursor: "pointer" }}>Avisos de la última sincronización</summary><pre className="xs" style={{ whiteSpace: "pre-wrap" }}>{last.result.errores.join("\n")}</pre></details>
          ) : null}
          <div className="between"><span className="body">Estado de la instalación</span><Link href="/perfil/estado" className="small" style={{ fontWeight: 600 }}>Comprobar</Link></div>
          <form action="/api/logout" method="post"><button className="btn secondary" style={{ width: "100%" }}>Cerrar sesión</button></form>
        </section>
      </main>
      <TabBar />
    </>
  );
}

