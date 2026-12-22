// Biblioteca de sesiones de running: cada tipo con su para qué, cuándo usarlo y cómo progresar.
// Basada en la metodología clásica del entrenamiento de fondo (zonas aeróbicas, umbral, VO2máx,
// ritmo específico, fuerza y velocidad, puesta a punto). El entrenador elige de aquí al planificar
// y adapta ritmos, volumen y recuperaciones al atleta.

import { cleanStrength } from "../strength";

export type WorkoutFamily = "suave" | "aerobico" | "largo" | "umbral" | "vo2" | "especifico" | "fuerza_velocidad" | "control" | "afinamiento";

export interface WorkoutType {
  id: string;
  nombre: string;
  familia: WorkoutFamily;
  /** Qué cualidad trabaja y para qué sirve. */
  para: string;
  /** Estructura base y cómo progresar (de menos a más). */
  como: string;
  /** Intensidad de la parte principal. */
  ritmo: string;
  /** En qué fases encaja. */
  fases: ("base" | "desarrollo" | "especifico" | "afinamiento")[];
  /** Advertencias (rodillas, cuándo no). */
  ojo?: string;
}

export const FAMILY_LABEL: Record<WorkoutFamily, string> = {
  suave: "Recuperación",
  aerobico: "Base aeróbica",
  largo: "Resistencia",
  umbral: "Umbral",
  vo2: "Potencia aeróbica (VO2máx)",
  especifico: "Ritmo de carrera",
  fuerza_velocidad: "Fuerza y velocidad",
  control: "Test",
  afinamiento: "Puesta a punto",
};

export const WORKOUTS: WorkoutType[] = [
  // ---- Suave y aeróbico ----
  { id: "regenerativo", nombre: "Rodaje regenerativo", familia: "suave", para: "Recuperar tras un día duro moviendo las piernas sin sumar fatiga.", como: "20-40 min continuos, muy cómodo.", ritmo: "Z1, conversación fácil", fases: ["base", "desarrollo", "especifico", "afinamiento"] },
  { id: "rodaje", nombre: "Rodaje aeróbico", familia: "aerobico", para: "Construir la base: capilares, mitocondrias, economía. El grueso del volumen semanal.", como: "40-70 min continuos. Progresar alargando 5-10 min cada 1-2 semanas.", ritmo: "Z2", fases: ["base", "desarrollo", "especifico"] },
  { id: "rodaje_rectas", nombre: "Rodaje con rectas", familia: "aerobico", para: "Mantener la velocidad y la técnica sin cansancio: zancada, cadencia, coordinación.", como: "Rodaje de 30-50 min + 6-8 rectas de 15-20 s progresivas (no sprint) con 1 min andando o trotando.", ritmo: "Z2 y rectas a ritmo de 3K-5K, relajado", fases: ["base", "desarrollo", "especifico", "afinamiento"] },
  { id: "progresivo", nombre: "Rodaje progresivo", familia: "aerobico", para: "Aprender a acelerar con fatiga y tocar umbral sin una sesión dura completa.", como: "45-60 min: 2/3 en Z2 y el último tercio subiendo hasta ritmo de media maratón (o umbral los últimos 5-10 min).", ritmo: "Z2 → umbral al final", fases: ["base", "desarrollo", "especifico"] },
  { id: "fartlek", nombre: "Fartlek", familia: "aerobico", para: "Variedad e intensidad suave sin presión de ritmos: transición de la base a las series.", como: "35-50 min con 6-10 cambios de 1-3 min fuertes y recuperación de 1-2 min trotando. Progresar alargando los cambios.", ritmo: "Cambios entre ritmo de 10K y umbral, a sensaciones", fases: ["base", "desarrollo"] },
  // ---- Largo ----
  { id: "tirada_larga", nombre: "Tirada larga", familia: "largo", para: "Resistencia aeróbica, uso de grasas y fortaleza muscular y mental.", como: "Para 10K: 70-90 min; para media: 90-120 min. Subir como máximo 10-15 min cada 2 semanas.", ritmo: "Z2, cómodo", fases: ["base", "desarrollo", "especifico"] },
  { id: "tirada_larga_final_rapido", nombre: "Tirada larga con final rápido", familia: "largo", para: "Correr rápido con las piernas cansadas, como al final de una carrera.", como: "Tirada larga con los últimos 10-20 min a ritmo de media maratón o umbral.", ritmo: "Z2 y final a ritmo de media/umbral", fases: ["desarrollo", "especifico"], ojo: "Cuenta como sesión de calidad de la semana." },
  // ---- Umbral ----
  { id: "tempo", nombre: "Tempo continuo", familia: "umbral", para: "Subir el umbral: mantener ritmos altos más tiempo sin acumular lactato.", como: "Calentar 15 min + 20-30 min continuos a umbral + 10 min suave. Empezar por 15-20 min.", ritmo: "Umbral: 'cómodamente duro', ~ritmo que aguantaría 1 h (algo más lento que su 10K)", fases: ["desarrollo", "especifico"] },
  { id: "intervalos_umbral", nombre: "Intervalos de umbral", familia: "umbral", para: "Mismo estímulo que el tempo pero más volumen a ese ritmo gracias a pausas cortas.", como: "3-5 × 6-10 min (o 3-4 × 2 km) a umbral con 1-2 min de trote. Progresar: más bloques o bloques más largos.", ritmo: "Umbral", fases: ["base", "desarrollo", "especifico"] },
  { id: "series_rotas", nombre: "Series rotas", familia: "umbral", para: "Volumen de calidad a ritmo de 10K con pausas muy cortas dentro de cada serie: aguantar el ritmo con fatiga.", como: "4 × (600 + 400 m) con 30 s entre las dos partes y 80-90 s entre bloques. Progresar: 5 bloques o 1000 = 600+400 → 800+400.", ritmo: "Ritmo de 10K (el 400 un poco más rápido)", fases: ["desarrollo", "especifico"] },
  { id: "over_under", nombre: "Cambios sobre el umbral", familia: "umbral", para: "Tolerar y limpiar lactato: alternar por encima y por debajo del umbral sin parar.", como: "3-4 bloques de 1,2-2 km alternando 200 m rápido / 200 m a umbral, con 2-3 min de trote entre bloques.", ritmo: "200 a ritmo de 5K · 200 a umbral", fases: ["desarrollo", "especifico"] },
  // ---- VO2máx ----
  { id: "series_1000", nombre: "Series clásicas de 1000", familia: "vo2", para: "Potencia aeróbica (VO2máx) y ritmo sostenido rápido. Sirven de referencia para ver progreso.", como: "4-6 × 1000 m con 2-3 min de recuperación. Progresar: más series (4→6) antes que más rápido.", ritmo: "Entre ritmo de 5K y 10K", fases: ["desarrollo", "especifico"] },
  { id: "series_400", nombre: "Series cortas de 400", familia: "vo2", para: "Velocidad aeróbica y economía a ritmos altos con poca fatiga muscular.", como: "10-16 × 400 m con 60-90 s de trote. Progresar: más repeticiones o recuperación más corta.", ritmo: "Ritmo de 3K-5K", fases: ["base", "desarrollo", "especifico"] },
  { id: "escalera", nombre: "Series en escalera / pirámide", familia: "vo2", para: "Trabajar varios ritmos en una sesión: más largo y controlado, más corto y rápido. Muy amena.", como: "400-800-1200-1600 (y bajar 800-400 en pirámide) con 2 min de recuperación (o 90 s tras las cortas).", ritmo: "1600 a ritmo de 10K, 1200-800 a ritmo de 5K, 400 algo más rápido", fases: ["desarrollo", "especifico"] },
  { id: "30_30", nombre: "30/30", familia: "vo2", para: "Mucho tiempo cerca del VO2máx con poco desgaste: ideal para empezar con la intensidad.", como: "2 bloques de 8-12 × 30 s rápido / 30 s trote, con 3 min entre bloques.", ritmo: "Los 30 s a ritmo de 3K; el trote, suave de verdad", fases: ["base", "desarrollo", "especifico"] },
  { id: "series_largas_vo2", nombre: "Series de 3-4 minutos", familia: "vo2", para: "Estímulo máximo del VO2máx: el tiempo justo para llegar arriba y sostenerlo.", como: "4-5 × 3-4 min con 2-3 min de trote.", ritmo: "Ritmo de 5K", fases: ["desarrollo", "especifico"] },
  // ---- Específico ----
  { id: "ritmo_carrera", nombre: "Series a ritmo de carrera", familia: "especifico", para: "Automatizar el ritmo objetivo y ganar confianza: la sesión clave de las últimas semanas.", como: "Para 10K: 5-6 × 1600 m o 3 × 3 km con 90 s-2 min. Para media: 3-4 × 3-5 km con 2 min. Progresar alargando las series o acortando la pausa.", ritmo: "Ritmo objetivo de su carrera A", fases: ["especifico"] },
  { id: "combinado", nombre: "Sesión combinada", familia: "especifico", para: "Simular la carrera: ritmo sostenido y luego cambiar a más rápido con fatiga.", como: "2-3 km a umbral + 3 min trote + 4-6 × 400 m a ritmo de 5K con 1 min.", ritmo: "Umbral y luego ritmo de 5K", fases: ["especifico"] },
  // ---- Fuerza y velocidad ----
  { id: "cuestas_cortas", nombre: "Cuestas cortas", familia: "fuerza_velocidad", para: "Fuerza y potencia (reclutar fibras) con muy poco desgaste. Prevención de lesiones.", como: "Rodaje de 30-40 min + 8-12 × 10-15 s cuesta arriba muy rápido (pendiente fuerte), bajando andando con recuperación completa.", ritmo: "Casi máximo, pero corto", fases: ["base", "desarrollo"], ojo: "Bajar andando, nunca corriendo. Si molesta la rodilla, menos repeticiones." },
  { id: "cuestas_medias", nombre: "Cuestas de 60-90 s", familia: "fuerza_velocidad", para: "Fuerza-resistencia y potencia aeróbica con menos impacto que en llano.", como: "6-10 × 60-90 s cuesta arriba fuerte (pendiente 4-6 %), bajada trotando suave.", ritmo: "Esfuerzo de 5K", fases: ["base", "desarrollo"], ojo: "La bajada carga la rodilla: suave o andando si hay molestias." },
  { id: "tecnica", nombre: "Técnica y progresivos", familia: "fuerza_velocidad", para: "Eficiencia de zancada y velocidad sin cansancio.", como: "Rodaje suave de 20-30 min + 10 min de técnica (skipping, talones, zancada) + 6-8 × 80-100 m progresivos.", ritmo: "Progresivos hasta ritmo de 1500-3K, relajado", fases: ["base", "desarrollo", "especifico", "afinamiento"] },
  // ---- Test y afinamiento ----
  { id: "test", nombre: "Test de control", familia: "control", para: "Medir el estado y recalcular ritmos. Cada 4-6 semanas, nunca en semana de mucha carga.", como: "Calentar 15-20 min + 3 km o 5 km a tope controlado (o 30 min a máximo sostenible) + 10 min suave.", ritmo: "Máximo sostenible", fases: ["desarrollo", "especifico"], ojo: "Una carrera C en la semana también vale de test." },
  { id: "activacion", nombre: "Activación precarrera", familia: "afinamiento", para: "Llegar fresco y con chispa: mantener intensidad bajando mucho el volumen.", como: "20-30 min suaves + 3-4 × 400 m o 2-3 × 1 km a ritmo de carrera con 2 min.", ritmo: "Ritmo de carrera, sin pasarse", fases: ["afinamiento"] },
];

const BY_ID = new Map(WORKOUTS.map((w) => [w.id, w]));
export const workoutById = (id: unknown) => (typeof id === "string" ? BY_ID.get(id.trim()) : undefined);

/** Fase del plan según las semanas que faltan para la carrera A. */
export function trainingPhase(weeksToRace: number | null): { fase: "base" | "desarrollo" | "especifico" | "afinamiento"; texto: string } {
  if (weeksToRace == null) return { fase: "base", texto: "Sin carrera objetivo: mantenimiento con base aeróbica, una sesión de umbral y otra variada (VO2máx o fuerza) por semana, rotando tipos." };
  if (weeksToRace <= 2) return { fase: "afinamiento", texto: "PUESTA A PUNTO: baja el volumen un 30-50 %, mantén algo de intensidad corta (activación, rectas). Nada nuevo." };
  if (weeksToRace <= 8) return { fase: "especifico", texto: "ESPECÍFICO: la calidad gira alrededor del ritmo de carrera (series a ritmo de carrera, combinadas, series rotas) más una de VO2máx o umbral. Tests o carreras C como control." };
  if (weeksToRace <= 16) return { fase: "desarrollo", texto: "DESARROLLO: alterna umbral y VO2máx (una de cada por semana), tirada larga creciendo y cuestas para fuerza." };
  return { fase: "base", texto: "BASE: mucho aeróbico (rodajes, progresivos, rectas, fartlek), cuestas cortas para fuerza y como mucho una sesión de umbral o 30/30 suave por semana." };
}

/** El catálogo para el prompt, agrupado por familia. */
export function workoutCatalogForPrompt(): string {
  const fams = [...new Set(WORKOUTS.map((w) => w.familia))];
  return fams
    .map((f) => `### ${FAMILY_LABEL[f]}\n${WORKOUTS.filter((w) => w.familia === f)
      .map((w) => `- [${w.id}] ${w.nombre} — ${w.para} Cómo: ${w.como} Ritmo: ${w.ritmo}. Fases: ${w.fases.join(", ")}.${w.ojo ? ` Ojo: ${w.ojo}` : ""}`)
      .join("\n")}`)
    .join("\n");
}

export const WORKOUT_RULES = `CÓMO ELEGIR LAS SESIONES DE RUNNING (eres un entrenador que sabe por qué pone cada cosa):
- Cada sesión de running sale de la BIBLIOTECA DE SESIONES: pon su id en "target.tipo" y adáptala a él (ritmos con sus marcas y zonas, volumen según su nivel y su semana, recuperaciones). El título puede ser propio y concreto ("5 × 1000 a 4:20").
- Primero decide QUÉ cualidad toca esta semana según la FASE y su estado; luego el tipo. Normalmente: 1-2 sesiones de calidad (de familias distintas: p. ej. una de umbral y otra de VO2máx o de ritmo de carrera), una tirada larga y el resto suave. Si esa semana ya tiene hybrid/CrossFit fuerte, cuenta como calidad.
- VARIEDAD CON SENTIDO: mira su HISTORIAL. No repitas el mismo tipo de calidad dos semanas seguidas salvo en un bloque de 2-3 semanas en el que progresa a propósito (más series, pausa más corta, algo más rápido): dilo en "why" ("semana 2 del bloque: 5 × 1000 en vez de 4"). Después de un bloque, rota a otra cualidad o a otro tipo de la misma familia.
- Progresión: cada semana un poco más que la anterior en la sesión clave (no todo a la vez), y cada 3-4 semanas una semana de descarga (−20-30 % de volumen).
- En "why" explica qué cualidad trabaja y por qué ahora (fase, lo que hizo las semanas anteriores, lo que viene).
- Respeta las advertencias ("Ojo"). Solo si hay una MOLESTIA ABIERTA en el contexto, evita el tipo de sesión que la agrave (p. ej. rodilla: bajadas y cuestas medias); el resto, normal.`;

/** Limpia el target: el tipo solo si es de la biblioteca de running, y los bloques de ejercicios solo en fuerza. */
export function cleanTipo<T extends Record<string, unknown> | null | undefined>(target: T, sport: string | undefined): T {
  if (!target || typeof target !== "object") return target;
  const { tipo, ...rest } = cleanStrength(target, sport) as Record<string, unknown>;
  const w = sport === "running" ? workoutById(tipo) : undefined;
  return (w ? { ...rest, tipo: w.id } : rest) as T;
}
