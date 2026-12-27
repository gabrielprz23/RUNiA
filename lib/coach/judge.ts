// Cómo se juzga cada tipo de sesión: qué es lo normal en ella, qué mirar y qué NO es un fallo.
// Sin dependencias de servidor. Cada id de la biblioteca (workouts.ts) debe tener su ficha: lo comprueba un test.
import type { PlanStep } from "../laps";
import { isVaried } from "../activity-metrics";
import { workoutById } from "./workouts";

/**
 * steady = ritmo parejo de principio a fin · progressive = acelera a propósito · blocks = partes distintas (calentar, fuerte, soltar)
 * varied = alterna fuerte y recuperación · hills = lo mismo, en cuesta · free = a sensaciones · race = carrera con dorsal
 */
export type Pattern = "steady" | "progressive" | "blocks" | "varied" | "hills" | "free" | "race";
export interface Judge { nombre?: string; patron: Pattern; como: string }

const SIN_PULSO_CORTO = "En repeticiones de menos de 2 min el pulso no llega a subir: no lo uses para decir que fueron flojas.";

export const JUDGE: Record<string, Judge> = {
  // Suave y aeróbico
  regenerativo: { patron: "steady", como: "Lo correcto es ir MUY suave: ir lento es acertar, nunca un fallo, y que sea corto también. Solo es mejorable si fue demasiado rápido o el pulso subió a Z3 o más." },
  rodaje: { patron: "steady", como: "Mira si el pulso se quedó en Z2 y si el ritmo fue parejo. Unos segundos arriba o abajo por km (cuestas, cruces, viento) no son nada. El primer km suele salir más lento: es calentar. Más lento que el objetivo pero en su zona de pulso está bien." },
  rodaje_rectas: { patron: "varied", como: `Son dos cosas: el rodaje (suave y parejo) y las rectas (cortas y rápidas, con pausa andando o trotando). Los km con rectas pueden salir más rápidos o más lentos según cuánta pausa lleven. De las rectas, mira solo si fueron ágiles; son relajadas, no a tope. ${SIN_PULSO_CORTO}` },
  progresivo: { patron: "progressive", como: "Tiene que ir de MENOS A MÁS: empezar lento y acabar rápido es hacerlo bien, y el pulso sube porque sube el ritmo (no es fatiga ni deriva). Mira si cada parte fue más rápida que la anterior y si el final llegó al ritmo pedido. Fallo sería salir rápido y no poder progresar." },
  fartlek: { patron: "varied", como: "Cambios de ritmo a sensaciones: fuerte y suave se alternan. Los km salen desiguales SIEMPRE y es lo que se busca. Mira si los cambios fuertes fueron fuertes hasta el último y si trotó de verdad entre ellos. No pidas ritmos exactos: es una sesión sin presión de reloj." },
  // Largo
  tirada_larga: { patron: "steady", como: "Lo que cuenta es el tiempo o la distancia a pulso cómodo. Que el pulso suba algo en el último tercio, o que el ritmo caiga unos segundos, es normal en una tirada larga: solo es mejorable si la caída es clara (más de unos 15 s/km) o si salió más rápido de lo pedido." },
  tirada_larga_final_rapido: { patron: "blocks", como: "Tirada cómoda y un FINAL RÁPIDO pedido. Que acelere al final y que ahí suba el pulso es el objetivo. Júzgalas por separado: la parte larga, suave y pareja; el final, si llegó al ritmo y lo sostuvo." },
  // Umbral
  tempo: { patron: "blocks", como: "Calentamiento suave, un bloque fuerte seguido y vuelta a la calma suave. Juzga SOLO el bloque: si llegó al ritmo y lo mantuvo parejo. El pulso sube poco a poco dentro del bloque y es normal. No compares el bloque con el calentamiento ni con el final." },
  intervalos_umbral: { patron: "varied", como: "Bloques largos a umbral con trote corto. Mira si los bloques salieron parejos entre sí y dentro de su ritmo; correrlos más rápido de lo pedido no es mejor (deja de ser umbral). El trote entre bloques va lento a propósito, y el pulso algo más alto en cada bloque es normal." },
  series_rotas: { patron: "varied", como: "Cada serie va partida en dos trozos con una pausa muy corta en medio, y pausa más larga entre bloques. El segundo trozo suele ir algo más rápido a propósito. Compara trozos iguales entre sí (los largos con los largos, los cortos con los cortos). No esperes que recupere en la pausa corta: es a propósito." },
  over_under: { patron: "varied", como: "Dentro de cada bloque se alterna un trozo rápido y otro a umbral, sin parar: ese vaivén ES la sesión. El trozo a umbral es más lento por diseño. Mira si el último bloque aguantó como el primero." },
  // VO2máx
  series_1000: { patron: "varied", como: "Mira si las repeticiones salieron parejas: la última parecida a la primera es la mejor señal. Que el pulso sea más alto en cada una es normal. Salir demasiado rápido en la primera y pagar en las últimas sí es mejorable." },
  series_400: { patron: "varied", como: `Compara repeticiones entre sí (2-4 s arriba o abajo no es nada: el GPS no da para más). ${SIN_PULSO_CORTO} El trote entre series es muy lento a propósito.` },
  escalera: { patron: "varied", como: "Las repeticiones tienen DISTINTAS distancias y cada una su ritmo: las cortas más rápidas, las largas más lentas. Nunca digas que perdió ritmo porque una larga fue más lenta que una corta. Compara solo las que tengan la misma distancia o cada una con su objetivo." },
  "30_30": { patron: "varied", como: "Medio minuto rápido y medio suave: por km sale un ritmo medio que no significa nada, y en 30 s el GPS es poco fiable. Mira si completó las repeticiones y si el pulso se fue acumulando arriba (es lo que se busca, no baja en los 30 s suaves)." },
  series_largas_vo2: { patron: "varied", como: "Repeticiones de 3-4 min muy fuertes. Mira si las sostuvo hasta la última y si el pulso llegó alto al final de cada una. Que el pulso arranque bajo en cada repetición es normal: tarda un par de minutos en subir." },
  // Específico
  ritmo_carrera: { patron: "varied", como: "El objetivo es CLAVAR el ritmo de su carrera, ni más lento ni más rápido: ir 5-10 s/km más rápido también es salirse. Compara cada repetición con ese ritmo. Las pausas van lentas a propósito." },
  combinado: { patron: "varied", como: "Son dos partes distintas: una sostenida a umbral y después series cortas más rápidas, con trote en medio. Júzgalas por separado, cada una con su ritmo. El trote que las separa es a propósito." },
  // Fuerza y velocidad
  cuestas_cortas: { patron: "hills", como: `Unos segundos muy fuertes cuesta arriba y bajada ANDANDO con recuperación completa: por eso los km de las cuestas salen lentísimos y con el pulso bajo. Es exactamente lo pedido. No juzgues ritmos por km. ${SIN_PULSO_CORTO}` },
  cuestas_medias: { patron: "hills", como: "Subir fuerte y bajar trotando o andando. Cuesta arriba el ritmo es lento aunque el esfuerzo sea máximo: no lo compares con sus ritmos en llano. Mira el pulso al final de cada subida y si aguantó todas parecidas." },
  tecnica: { patron: "varied", como: "Rodaje, ejercicios de técnica casi en el sitio (los km salen muy lentos o con paradas) y progresivos cortos. No se juzga ni el ritmo por km ni la carga: es una sesión ligera a propósito." },
  // Test y afinamiento
  test: { patron: "blocks", como: "Juzga SOLO el bloque a tope: tiempo, reparto del esfuerzo y pulso. El calentamiento y la vuelta a la calma no cuentan. Saca una conclusión útil para sus ritmos." },
  activacion: { patron: "varied", como: "Sesión corta y fácil antes de una carrera: poco volumen y poca carga es lo que toca. Nunca digas que se quedó corta. Mira solo si los toques a ritmo salieron sueltos y sin pasarse." },
  // Híbridas
  hib_tramos: { patron: "varied", como: "Repite los tramos de su prueba con pausa parado o andando: el ritmo por km mezcla tramo y pausa. Lo único que importa es que el último tramo salga como el primero." },
  hib_cargada: { patron: "varied", como: "Ejercicios de piernas y, sin descanso, un tramo corriendo. Las paradas son los ejercicios. Sale más lento que en fresco y con el pulso alto a propósito. Mira si los tramos se parecen entre sí." },
  hib_umbral_partido: { patron: "varied", como: "Repeticiones a umbral con pausas muy cortas, agrupadas en bloques con un trote más largo entre ellos. Mira si salieron parejas y a umbral, no más rápidas. Que no recupere en las pausas cortas es a propósito." },
  hib_arranques: { patron: "varied", como: "Un rodaje con paradas y salidas a ritmo de tramo: parar y volver a arrancar ES la sesión. No digas que fue irregular. Mira si las salidas llegaron al ritmo sin pasarse." },
  hib_ensayo: { patron: "varied", como: "Ensayo de la carrera de su prueba, con esfuerzo entre tramos. Compara los tramos entre sí (el primero, contenido; el último, igual) y saca una conclusión para el día de la prueba. Lo que hay entre tramos no se juzga por el ritmo." },
  // Fuera de la biblioteca
  carrera: { nombre: "Carrera con dorsal", patron: "race", como: "Es una COMPETICIÓN: valora el resultado frente a su objetivo y a sus marcas, y cómo repartió el esfuerzo. Antes de señalar un km lento mira el desnivel, el avituallamiento o la aglomeración de la salida. El pulso alto toda la carrera es lo normal: no es deriva ni fatiga acumulada. Reconoce primero el logro. Si la corrió como entreno, júzgala así." },
  libre: { nombre: "Sesión libre", patron: "free", como: "Es una sesión libre, sin ritmos: la corre a sensaciones, con amigos o donde quiera. No juzgues ritmos ni regularidad, ni le reproches cambios o paradas. Di qué le ha aportado y cómo encaja en su semana." },
  cambios: { nombre: "Sesión con cambios de ritmo", patron: "varied", como: "Se alternan partes fuertes y suaves. Los km desiguales son lo normal. Mira si las partes fuertes se mantuvieron y si recuperó entre ellas." },
  bloques: { nombre: "Sesión por partes", patron: "blocks", como: "Tiene partes con ritmos distintos (por ejemplo calentar, parte principal y soltar). Juzga cada una por separado, frente a lo que pedía." },
  continuo: { nombre: "Carrera continua", patron: "steady", como: "Mira el pulso y si el ritmo fue parejo. Si no había nada planificado, no des por hecho qué quería hacer: describe lo que ha salido y qué le aporta, sin suponer que un cambio de ritmo fue un fallo." },
};

/** Lo que no es correr: qué mirar y qué no. */
export const JUDGE_SPORT: Record<string, string> = {
  hybrid: "Se alterna correr con estaciones de fuerza. Los tramos de carrera pueden tener distancias distintas y llegan con las piernas cargadas; el primero suele ser el calentamiento. Compara solo tramos de distancia parecida. Un tramo más lento justo después de trineo, zancadas, burpees o wall balls es lo esperable: explícalo, no lo reproches. Las paradas son las estaciones. Pulso alto toda la sesión: normal.",
  fuerza: "No hay ritmos ni kilómetros que valorar. El pulso sube y baja con cada serie y es normal que la media sea baja: no digas que fue floja por eso. Habla del trabajo hecho y de cómo encaja con la carrera.",
  padel: "Deporte de puntos: el pulso sube y baja todo el rato y no hay ritmo que valorar. Ni parciales, ni regularidad, ni zonas de running. Habla de la carga y de cómo afecta a los próximos días de correr.",
  futbol: "Sprints, paradas y cambios: ni ritmo medio, ni parciales, ni regularidad. Habla de la carga (sobre todo en las piernas) y de cómo encaja con la semana.",
  ciclismo: "La velocidad depende del desnivel, el viento, los semáforos y el grupo: no digas que aflojó por ir más lento en una parte. Habla de la duración, el pulso y la carga; a igual esfuerzo, el pulso va más bajo que corriendo.",
  natacion: "Se nada por series con descansos en la pared: los parones son parte del entreno. El pulso en el agua es poco fiable. No juzgues la regularidad.",
  caminar: "Es movimiento suave: ir despacio y parar es lo normal. Una o dos frases bastan.",
};
JUDGE_SPORT.crossfit = JUDGE_SPORT.hybrid;
JUDGE_SPORT.tenis = JUDGE_SPORT.padel;
const JUDGE_OTHER = "No es running: no juzgues ritmo, parciales ni regularidad. Las pausas y los cambios de intensidad son normales. Habla de la duración, el pulso y la carga, y de cómo encaja con la semana.";

const INFER: [RegExp, string][] = [
  [/30\s*[/"''-]\s*30/i, "30_30"], [/fartlek/i, "fartlek"], [/cuestas?/i, "cuestas_medias"], [/escalera|pir[aá]mide/i, "escalera"], [/\brectas?\b/i, "rodaje_rectas"], [/t[eé]cnica/i, "tecnica"], [/progresiv/i, "progresivo"], [/arranques/i, "hib_arranques"], [/cambios sobre|over.?under/i, "over_under"], [/umbral partido/i, "hib_umbral_partido"],
  [/activaci[oó]n/i, "activacion"], [/\btest\b/i, "test"], [/final r[aá]pido/i, "tirada_larga_final_rapido"],
  [/(\d\s*[x×]\s*\(?\d|series?|interval|bloques).*(umbral|tempo)|(umbral|tempo).*(\d\s*[x×]\s*\(?\d|series?|interval|bloques)/i, "intervalos_umbral"],
  [/tempo|umbral/i, "tempo"], [/\bseries?\b|\d+\s*[x×]\s*\(?\d|interval|cambios? de ritmo/i, "cambios"], [/tirada|\blarga\b/i, "tirada_larga"], [/regenerativ|recuperaci[oó]n/i, "regenerativo"], [/rodaje|suave/i, "rodaje"],
];

/** Qué tipo de sesión era: lo que dice el plan; si no lo dice, su título y sus pasos; y si no hay plan, lo que se ve en los datos. */
export function sessionType(o: { tipo?: unknown; title?: string | null; details?: string | null; name?: string | null; pasos?: PlanStep[] | null; race?: boolean; planned?: boolean; varied?: boolean }): string {
  if (o.race) return "carrera";
  // Si los pasos alternan fuerte y suave, eso manda aunque la hayan llamado "rodaje" o "tempo"
  const alternating = isVaried(null, o.pasos);
  const fix = (id: string) => (alternating && ["steady", "blocks", "progressive"].includes(judgeOf(id).patron) ? (id === "tempo" ? "intervalos_umbral" : "cambios") : id);
  const known = workoutById(o.tipo)?.id;
  if (known) return fix(known);
  // Primero el título (dice qué es); los detalles nombran también el calentamiento y otras cosas
  for (const t of [o.title, o.name]) for (const [re, id] of INFER) if (t && re.test(t)) return fix(id);
  if (alternating) return "cambios";
  const parts = (o.pasos ?? []).filter((s) => s.tipo);
  if (parts.length > 1) return "bloques";
  if (o.planned && !parts.length) { for (const [re, id] of INFER) if (o.details && re.test(o.details)) return id; return "libre"; }
  return o.varied ? "cambios" : "continuo";
}

export const judgeOf = (type: string): Judge => JUDGE[type] ?? JUDGE.continuo;
export const typeName = (type: string) => judgeOf(type).nombre ?? workoutById(type)?.nombre ?? "Carrera";

/** Ficha para el análisis. */
export function judgeText(sport: string, type: string | null): string {
  if (sport !== "running" || !type) return `## CÓMO JUZGAR ESTA SESIÓN (manda sobre cualquier otra regla)\n${JUDGE_SPORT[sport] ?? JUDGE_OTHER}`;
  const j = judgeOf(type);
  return `## CÓMO JUZGAR ESTA SESIÓN (manda sobre cualquier otra regla)\nTipo: ${typeName(type)}. ${j.como}${j.patron === "race" || j.patron === "free" ? "" : "\nSi los datos dejan claro que al final hizo otra cosa (la cortó, la cambió por un rodaje…), dilo y júzgala por lo que hizo."}`;
}

/** Aviso corto junto a los parciales por km (chat y resúmenes). */
export function splitsNote(type: string): string {
  const p = judgeOf(type).patron, n = typeName(type).toLowerCase();
  return p === "varied" ? ` (${n}: alterna fuerte y suave; los km lentos llevan las recuperaciones que tocaban, no son bajones)`
    : p === "hills" ? ` (${n}: subir y bajar andando o trotando sale lento a propósito)`
      : p === "progressive" ? ` (${n}: empezar lento y acabar rápido es lo pedido)`
        : p === "blocks" ? ` (${n}: calentar y soltar van lentos a propósito; solo se juzga la parte fuerte)`
          : p === "free" ? ` (${n}: a sensaciones, sin ritmos que cumplir)` : "";
}
