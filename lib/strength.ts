// Biblioteca de fuerza y movilidad para corredores. El entrenador monta las sesiones con estos ejercicios
// (solo los que se pueden hacer con el material que tiene) y la app enseña cómo se hace cada uno.

export type Material = "cuerpo" | "goma" | "mancuernas" | "kettlebell" | "gimnasio";
export const MATERIALS: { key: Material; label: string }[] = [
  { key: "goma", label: "Gomas" },
  { key: "mancuernas", label: "Mancuernas" },
  { key: "kettlebell", label: "Kettlebell" },
  { key: "gimnasio", label: "Gimnasio completo" },
];

export type StrengthZone = "rodilla" | "cadera" | "gemelo" | "gluteo" | "core" | "empuje" | "traccion" | "salto" | "movilidad";
const ZONE_LABEL: Record<StrengthZone, string> = {
  rodilla: "Piernas (dominante de rodilla)", cadera: "Piernas (dominante de cadera)", gemelo: "Gemelo, sóleo y pie", gluteo: "Glúteo medio y estabilidad",
  core: "Core", empuje: "Tren superior, empuje", traccion: "Tren superior, tracción", salto: "Saltos y potencia", movilidad: "Movilidad",
};

export interface StrengthExercise { id: string; nombre: string; zona: StrengthZone; mat: Material[]; como: string }
const X = (id: string, nombre: string, zona: StrengthZone, mat: Material[], como: string): StrengthExercise => ({ id, nombre, zona, mat, como });

export const STRENGTH: StrengthExercise[] = [
  X("sentadilla", "Sentadilla", "rodilla", ["cuerpo"], "Pies a la anchura de los hombros. Baja sacando la cadera hacia atrás, con el pecho alto y las rodillas en la línea de los pies. Sube empujando el suelo."),
  X("sentadilla_goblet", "Sentadilla goblet", "rodilla", ["mancuernas", "kettlebell", "gimnasio"], "Sujeta el peso pegado al pecho. Baja controlando hasta donde mantengas la espalda recta y sube empujando con toda la planta."),
  X("sentadilla_barra", "Sentadilla con barra", "rodilla", ["gimnasio"], "Barra apoyada en la parte alta de la espalda. Coge aire, aprieta el abdomen, baja controlado y sube sin que las rodillas se metan hacia dentro."),
  X("sentadilla_isometrica", "Sentadilla isométrica en pared", "rodilla", ["cuerpo"], "Espalda apoyada en la pared y rodillas a unos 90 grados. Aguanta sin apoyar las manos en las piernas."),
  X("zancada_atras", "Zancada hacia atrás", "rodilla", ["cuerpo", "mancuernas", "kettlebell", "gimnasio"], "Da un paso atrás y baja la rodilla trasera cerca del suelo. Sube empujando con el talón de delante. El tronco, estable."),
  X("bulgara", "Sentadilla búlgara", "rodilla", ["cuerpo", "mancuernas", "kettlebell", "gimnasio"], "Empeine de atrás sobre un banco o una silla firme. Baja en vertical con el peso en la pierna de delante y sube sin impulsarte con la de atrás."),
  X("step_up", "Subida al cajón", "rodilla", ["cuerpo", "mancuernas", "kettlebell", "gimnasio"], "Pie entero sobre un cajón o escalón firme. Sube empujando solo con esa pierna y baja despacio, en unos 3 segundos."),
  X("step_down", "Bajada controlada de escalón", "rodilla", ["cuerpo"], "De pie sobre un escalón, baja un talón al suelo despacio con la otra pierna, con la rodilla alineada con el pie. Roza el suelo y vuelve."),
  X("peso_muerto_rumano", "Peso muerto rumano", "cadera", ["mancuernas", "kettlebell", "gimnasio"], "Rodillas algo flexionadas. Lleva la cadera atrás con la espalda recta y el peso pegado a las piernas, hasta notar tensión detrás del muslo. Vuelve apretando el glúteo."),
  X("peso_muerto_1p", "Peso muerto a una pierna", "cadera", ["cuerpo", "mancuernas", "kettlebell", "gimnasio"], "Apoyado en una pierna, inclina el tronco mientras la otra sube recta detrás. La cadera mira al suelo, sin abrirse. Vuelve despacio."),
  X("peso_muerto_barra", "Peso muerto con barra", "cadera", ["gimnasio"], "Barra pegada a las espinillas, espalda recta y abdomen firme. Empuja el suelo y termina de pie, sin echarte hacia atrás."),
  X("hip_thrust", "Empuje de cadera", "cadera", ["cuerpo", "mancuernas", "gimnasio"], "Parte alta de la espalda en un banco o sofá. Sube la cadera hasta alinear tronco y muslos, aprieta el glúteo un segundo y baja controlado."),
  X("puente_1p", "Puente de glúteo a una pierna", "cadera", ["cuerpo"], "Boca arriba, un pie apoyado y la otra pierna recogida. Sube la cadera sin que se incline hacia un lado y para un segundo arriba."),
  X("swing", "Swing con kettlebell", "cadera", ["kettlebell", "gimnasio"], "El impulso sale de la cadera, no de los brazos. Espalda recta y golpe de glúteo al subir, con la pesa hasta la altura del pecho."),
  X("curl_nordico", "Curl nórdico", "cadera", ["cuerpo", "gimnasio"], "De rodillas, con los pies sujetos. Déjate caer hacia delante lo más despacio que puedas y frena con las manos. Pocas repeticiones: es muy exigente."),
  X("isquio_deslizante", "Curl de isquios deslizando", "cadera", ["cuerpo"], "Boca arriba, talones sobre una toalla en suelo liso. Sube la cadera y estira las piernas despacio sin apoyarla. Recoge para volver."),
  X("gemelo_pie", "Elevación de gemelo de pie", "gemelo", ["cuerpo", "mancuernas", "gimnasio"], "En el borde de un escalón, sube todo lo que puedas, para un segundo y baja en 3 segundos hasta pasar la línea del escalón. Rodilla estirada."),
  X("gemelo_1p", "Elevación de gemelo a una pierna", "gemelo", ["cuerpo", "mancuernas", "gimnasio"], "Igual que de pie, con una sola pierna y un dedo en la pared para el equilibrio. Baja siempre despacio."),
  X("soleo", "Elevación de sóleo", "gemelo", ["cuerpo", "mancuernas", "gimnasio"], "Con la rodilla flexionada unos 30 grados durante todo el recorrido, sube y baja el talón despacio. También se puede hacer sentado con peso sobre los muslos."),
  X("tibial", "Elevación de puntas", "gemelo", ["cuerpo"], "Espalda en la pared y pies un poco adelantados. Levanta las puntas hacia las espinillas y baja controlando."),
  X("pie_corto", "Pie corto", "gemelo", ["cuerpo"], "Descalzo, acerca la base del dedo gordo al talón formando arco, sin encoger los dedos. Mantén unos segundos y suelta."),
  X("monster_walk", "Paso lateral con goma", "gluteo", ["goma"], "Goma por encima de las rodillas y media sentadilla. Da pasos laterales cortos sin juntar los pies del todo ni balancear el tronco."),
  X("abduccion", "Abducción tumbado de lado", "gluteo", ["cuerpo", "goma"], "De lado, pierna de arriba recta y algo por detrás del cuerpo. Súbela sin girar la cadera y baja despacio."),
  X("almeja", "Almeja", "gluteo", ["cuerpo", "goma"], "De lado, rodillas flexionadas y talones juntos. Abre la rodilla de arriba sin que la cadera ruede hacia atrás."),
  X("equilibrio_1p", "Equilibrio a una pierna", "gluteo", ["cuerpo"], "Una pierna, rodilla algo flexionada y cadera nivelada. Para hacerlo más difícil, gira la cabeza o cierra los ojos."),
  X("plancha", "Plancha", "core", ["cuerpo"], "Antebrazos en el suelo y cuerpo en línea. Aprieta abdomen y glúteo, sin hundir la zona lumbar."),
  X("plancha_lateral", "Plancha lateral", "core", ["cuerpo"], "Antebrazo bajo el hombro y cuerpo recto de lado, con la cadera alta. Más fácil si apoyas la rodilla de abajo."),
  X("copenhague", "Plancha Copenhague", "core", ["cuerpo"], "Plancha lateral con la pierna de arriba sobre un banco y la de abajo en el aire. Empieza apoyando la rodilla y pocos segundos."),
  X("dead_bug", "Dead bug", "core", ["cuerpo"], "Boca arriba, brazos y rodillas arriba. Baja a la vez un brazo y la pierna contraria sin que la zona lumbar se despegue del suelo."),
  X("bird_dog", "Bird dog", "core", ["cuerpo"], "A cuatro patas, estira un brazo y la pierna contraria a la vez, sin girar la cadera. Para un segundo y cambia."),
  X("pallof", "Press Pallof", "core", ["goma", "gimnasio"], "Goma o polea a un lado, a la altura del pecho. Estira los brazos al frente resistiendo el giro y vuelve despacio."),
  X("paseo_granjero", "Paseo del granjero", "core", ["mancuernas", "kettlebell", "gimnasio"], "Un peso en cada mano, hombros atrás y abdomen firme. Camina con pasos cortos sin balancearte."),
  X("flexiones", "Flexiones", "empuje", ["cuerpo"], "Cuerpo en línea y codos a unos 45 grados del tronco. Más fácil con las manos sobre un banco."),
  X("press_hombro", "Press de hombro", "empuje", ["mancuernas", "kettlebell", "gimnasio"], "Peso a la altura de los hombros. Empuja hacia arriba apretando abdomen y glúteo, sin arquear la espalda."),
  X("press_pecho", "Press de pecho", "empuje", ["mancuernas", "gimnasio"], "Tumbado en banco o suelo. Baja con los codos a unos 45 grados y empuja sin despegar los omóplatos."),
  X("remo", "Remo inclinado", "traccion", ["mancuernas", "kettlebell", "gimnasio"], "Tronco inclinado y espalda recta. Lleva el peso hacia la cadera juntando los omóplatos y baja despacio."),
  X("remo_goma", "Remo con goma", "traccion", ["goma"], "Goma sujeta a algo firme a la altura del pecho. Tira hacia ti juntando los omóplatos, sin encoger los hombros."),
  X("dominadas", "Dominadas o jalón al pecho", "traccion", ["gimnasio"], "Empieza bajando los hombros y tira con la espalda hasta que la barbilla pase la barra, o la barra llegue al pecho. Baja controlado."),
  X("salto_comba", "Saltos tipo comba", "salto", ["cuerpo"], "Saltos cortos y seguidos solo con el tobillo, rodillas casi estiradas y poco tiempo en el suelo."),
  X("salto_cajon", "Salto al cajón", "salto", ["gimnasio"], "Salta con los dos pies a un cajón que domines, cae suave y baja andando. Cada salto, con intención y descansado."),
  X("sentadilla_salto", "Sentadilla con salto", "salto", ["cuerpo"], "Baja a media sentadilla, salta lo más alto que puedas y cae suave, con las rodillas alineadas. Reinicia en cada salto."),
  X("saltos_1p", "Saltos cortos a una pierna", "salto", ["cuerpo"], "Botes pequeños hacia delante con una pierna, tobillo firme y caída estable. Pocas repeticiones y de calidad."),
  X("mov_tobillo", "Movilidad de tobillo en pared", "movilidad", ["cuerpo"], "Pie a unos centímetros de la pared. Lleva la rodilla a tocarla sin levantar el talón y vuelve."),
  X("mov_flexor", "Estiramiento de flexor de cadera", "movilidad", ["cuerpo"], "Rodilla de atrás en el suelo, aprieta el glúteo de ese lado y lleva la cadera hacia delante sin arquear la espalda."),
  X("mov_90_90", "Rotación de cadera 90/90", "movilidad", ["cuerpo"], "Sentado, ambas rodillas a 90 grados. Pasa las rodillas de un lado al otro despacio, con el tronco alto."),
  X("mov_isquio", "Movilidad de isquios", "movilidad", ["cuerpo"], "Boca arriba, sujeta un muslo en vertical y estira la rodilla hasta notar tensión suave. Flexiona y repite sin rebotes."),
  X("mov_toracica", "Rotación torácica", "movilidad", ["cuerpo"], "A cuatro patas, una mano detrás de la cabeza. Lleva el codo hacia el otro brazo y luego ábrelo hacia el techo, siguiéndolo con la mirada."),
  X("mov_gato", "Gato-camello", "movilidad", ["cuerpo"], "A cuatro patas, redondea la espalda hacia arriba y luego deja que baje, al ritmo de la respiración."),
  X("mov_world", "Zancada con rotación", "movilidad", ["cuerpo"], "Zancada larga, manos al suelo por dentro del pie. Gira el tronco y sube un brazo hacia el techo. Cambia de lado."),
  X("mov_sentadilla", "Sentadilla profunda mantenida", "movilidad", ["cuerpo"], "Baja a una sentadilla cómoda y profunda, agarrado a algo si hace falta, y abre las rodillas con los codos respirando."),
  X("mov_gluteo", "Estiramiento de glúteo", "movilidad", ["cuerpo"], "Boca arriba, cruza un tobillo sobre la rodilla contraria y acerca esa pierna al pecho hasta notar tensión suave."),
  X("mov_gemelo", "Estiramiento de gemelo y sóleo", "movilidad", ["cuerpo"], "Manos en la pared y pierna atrás con el talón apoyado. Primero con la rodilla estirada y después algo flexionada."),
];

const BY_ID = new Map(STRENGTH.map((x) => [x.id, x]));
export const strengthById = (id: unknown) => (typeof id === "string" ? BY_ID.get(id.trim()) : undefined);

export const FOCOS: Record<string, string> = { fuerza: "Fuerza para correr", general: "Fuerza general", potencia: "Potencia", core: "Core y estabilidad", movilidad: "Movilidad" };

export interface StrengthItem { id?: string; nombre: string; series: number | null; reps: string | null; peso?: string | null; descanso?: string | null }
export interface StrengthBlock { titulo: string; vueltas?: number | null; ejercicios: StrengthItem[] }

const txt = (v: unknown, n: number) => { const s = String(v ?? "").trim(); return s && s.toLowerCase() !== "null" ? s.slice(0, n) : null; };
const int = (v: unknown, max: number) => { const n = Math.round(Number(v)); return n >= 1 && n <= max ? n : null; };

/** Limpia los bloques que devuelve la IA. null si no hay ningún ejercicio válido. */
export function cleanBlocks(raw: unknown): StrengthBlock[] | null {
  if (!Array.isArray(raw)) return null;
  const out = raw.slice(0, 6).flatMap((b): StrengthBlock[] => {
    const o = (b ?? {}) as { titulo?: unknown; vueltas?: unknown; ejercicios?: unknown };
    const ejercicios = (Array.isArray(o.ejercicios) ? o.ejercicios : []).slice(0, 10).flatMap((e): StrengthItem[] => {
      const i = (e ?? {}) as Record<string, unknown>;
      const known = strengthById(i.id);
      const nombre = known?.nombre ?? txt(i.nombre, 60);
      if (!nombre) return [];
      return [{ ...(known ? { id: known.id } : {}), nombre, series: int(i.series, 12), reps: txt(i.reps, 40), peso: txt(i.peso, 60), descanso: txt(i.descanso, 30) }];
    });
    return ejercicios.length ? [{ titulo: txt(o.titulo, 50) ?? "Bloque", vueltas: int(o.vueltas, 10), ejercicios }] : [];
  });
  return out.length ? out : null;
}

/** Deja en una sesión de fuerza solo lo suyo (foco y bloques); en el resto de deportes quita los bloques. */
export function cleanStrength<T extends Record<string, unknown> | null | undefined>(target: T, sport: string | undefined): T {
  if (!target || typeof target !== "object") return target;
  const { bloques, foco, ...rest } = target as Record<string, unknown>;
  if (sport !== "fuerza") return rest as T;
  const b = cleanBlocks(bloques);
  const { pasos: _p, ritmo: _r, distancia_km: _d, ...own } = rest as Record<string, unknown>;
  return { ...own, ...(typeof foco === "string" && FOCOS[foco] ? { foco } : {}), ...(b ? { bloques: b } : {}) } as unknown as T;
}

/** "3 × 10 por pierna" (en un bloque por vueltas, solo las repeticiones). */
export const doseText = (e: StrengthItem, vueltas?: number | null) => [!vueltas && e.series && e.series > 1 ? `${e.series} ×` : null, e.reps].filter(Boolean).join(" ") || (e.series ? `${e.series} series` : "");

/** Los bloques en una línea, para el entrenador. */
export const blocksText = (b: StrengthBlock[]) => b.map((x) => `${x.titulo}${x.vueltas ? ` (${x.vueltas} vueltas)` : ""}: ${x.ejercicios.map((e) => `${e.nombre} ${doseText(e, x.vueltas)}${e.peso ? ` (${e.peso})` : ""}`.trim()).join(", ")}`).join(" | ");

/** Ejercicios que puede hacer con su material (el peso corporal siempre). */
export const availableStrength = (mat: Material[]) => STRENGTH.filter((x) => x.mat.some((m) => m === "cuerpo" || mat.includes(m) || mat.includes("gimnasio")));

export function strengthCatalogForPrompt(mat: Material[]): string {
  const list = availableStrength(mat);
  return (Object.keys(ZONE_LABEL) as StrengthZone[])
    .map((z) => { const xs = list.filter((x) => x.zona === z); return xs.length ? `- ${ZONE_LABEL[z]}: ${xs.map((x) => `[${x.id}] ${x.nombre}`).join(", ")}` : ""; })
    .filter(Boolean).join("\n");
}

// ---- Preferencias y pausas ----
export interface StrengthPrefs { sesiones: "auto" | 0 | 1 | 2 | 3; material: Material[] }
export const DEFAULT_STRENGTH: StrengthPrefs = { sesiones: "auto", material: [] };
export interface SportPause { sport: string; desde: string; hasta: string }

/** Pausas que tocan algún día entre dos fechas. */
export const pausesBetween = (ps: SportPause[], from: string, to: string) => ps.filter((p) => p.desde <= to && p.hasta >= from);

/** Cuántas sesiones de fuerza conviene poner esa semana, y por qué. */
export function strengthTarget(o: { prefs: StrengthPrefs; box: number; own: number; runs: number; daysToRace: number | null }): { n: number; why: string } {
  const { prefs, box, own, runs, daysToRace } = o;
  // Los días de fuerza de su semana tipo se respetan siempre
  if (prefs.sesiones !== "auto") return { n: Math.max(prefs.sesiones, own), why: prefs.sesiones === 0 && !own ? "no quiere sesiones de fuerza" : "es lo que ha elegido él" };
  if (daysToRace != null && daysToRace <= 7) return { n: own, why: "semana de carrera: sin fuerza añadida; si hay un hueco, movilidad suave de 15-20 min" };
  if (own) return { n: own, why: "los días de fuerza de su semana tipo" };
  if (box >= 2) return { n: 0, why: "ya trabaja la fuerza en el hybrid/CrossFit" };
  if (box === 1) return { n: 1, why: "solo un día de hybrid/CrossFit esta semana: una sesión corta (25-35 min) de lo que ahí no se trabaja" };
  return { n: runs >= 5 ? 1 : 2, why: "esta semana no hace fuerza en ningún otro sitio" };
}

export const STRENGTH_RULES = `CÓMO MONTAR LAS SESIONES DE FUERZA Y MOVILIDAD (sport "fuerza"; estas SÍ las diseñas tú enteras):
- Son para ayudarle en su objetivo, no para culturismo: piernas a una y dos piernas, cadera, gemelo y sóleo, glúteo medio y core; algo de tren superior. Elige los ejercicios de la BIBLIOTECA con su "id" exacto (ya está filtrada por SU material).
- Estructura en "target.bloques": 1) Activación (3-5 min, movilidad), 2) Principal (3-5 ejercicios), 3) Core o estabilidad (2-3), y si toca, 4) Movilidad final. Entre 5 y 9 ejercicios en total y 25-50 min ("duracion_min").
- "series" es un número y "reps" un texto corto ("8 por pierna", "10", "30 s"). Si un bloque va en circuito, pon "vueltas" y deja "series" en null.
- Carga: no conoces sus pesos, así que NO inventes kilos. En "peso" di cómo elegirlo ("que te sobren 2-3 repeticiones") o null si es con el peso del cuerpo. Si en el historial o en la conversación ha dicho qué peso mueve, úsalo.
- Fase: base → más volumen (3 × 10-12); desarrollo → más carga (3-4 × 6-8) y algún salto; específico → mantener con menos volumen (2-3 × 5-6) y saltos cortos; última semana antes de la carrera → solo movilidad y activación.
- Progresión: mira su HISTORIAL DE FUERZA. Mantén 3-4 semanas los ejercicios principales subiendo algo (una serie, repeticiones o carga) y cambia los secundarios.
- Colocación: en un día libre o el mismo día que un rodaje suave (en otro "slot"). Nunca el día antes de series, de tirada larga o de carrera. Deja siempre al menos un día de descanso completo a la semana.
- "foco": "fuerza" | "general" | "potencia" | "core" | "movilidad". "details": 1-2 frases de cómo hacer la sesión; los ejercicios NO los repitas ahí. "why": en qué le ayuda para su carrera.`;
