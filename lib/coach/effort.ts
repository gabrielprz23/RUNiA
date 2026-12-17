// Cómo debe medir el entrenador el esfuerzo de cada deporte (la nota "Según tus datos").
// Cada deporte tiene sus datos que mandan; la FC no significa lo mismo en todos.

const RULES: Record<string, string> = {
  running: `- Manda la FC COMPARADA: frente a sus SESIONES PARECIDAS (a igual ritmo, más FC = le ha costado más; menos FC = más fácil) y respecto a sus zonas y su FC máx.
- Después: deriva cardiaca (cuánto sube la FC en la segunda mitad a ritmo parecido), tiempo en Z4-Z5, duración y ritmo frente a sus marcas (series cerca de su ritmo de 5K/10K = duro).
- Rodaje en Z1-Z2 sin deriva = 2-4 aunque sea largo; tirada larga con deriva = 5-6; series o tempo = 6-8; carrera a tope = 9-10.`,
  hybrid: `- La FC NO sirve para puntuar: en hybrid va alta siempre porque no hay descansos. NO uses sus zonas de running ni el % de FC máx. como argumento.
- Mandan, por este orden: (1) el RITMO de los tramos de carrera frente a SU RITMO HABITUAL en hybrid (más lento = más suave; más rápido = más duro); (2) la CARGA de la pizarra: tipo de ejercicios (piernas, empujes, metabólicos como burpees, wall balls, remo, ski), pesos frente a lo que suele mover, repeticiones y volumen total; (3) la duración y la densidad (poco tiempo parado = más duro).
- La FC solo como desempate, comparada con su FC en otros hybrid.`,
  fuerza: `- La FC sirve poco (sube a picos en cada serie). Mandan la pizarra o lo que haya hecho: ejercicios, pesos frente a lo que suele mover, series y repeticiones, y la duración.
- Si no hay detalle de los ejercicios, puntúa con la duración y la FC comparada con sus otras sesiones de fuerza, y dilo.`,
  padel: `- FC de muñeca e intermitente: compárala con SUS OTRAS SESIONES de pádel (media y máxima), no con sus zonas de running.
- Mandan la duración, la FC media frente a su pádel habitual y el efecto aeróbico. Un partido largo y disputado = 5-7; peloteo o clase tranquila = 2-4.`,
  futbol: `- Mandan la duración, la FC media y máxima frente a SUS OTROS partidos, la distancia recorrida si la hay y el efecto aeróbico. Un partido completo suele ser 6-8; una pachanga corta, 4-6.`,
  ciclismo: `- FC comparada con sus otras salidas parecidas (en bici la FC va unos 10 ppm por debajo que corriendo al mismo esfuerzo), duración, velocidad media y desnivel.`,
  natacion: `- La FC de muñeca en el agua es poco fiable. Mandan la duración y el ritmo por 100 m frente a sus otras sesiones de natación.`,
  caminar: `- Suele ser 1-3. Sube solo con mucho desnivel, mucha duración o FC claramente por encima de lo habitual al caminar.`,
};
RULES.crossfit = RULES.hybrid;
RULES.tenis = RULES.padel.replace(/pádel/g, "tenis");

const FALLBACK = `- Compara la FC media y máxima y la duración con SUS OTRAS SESIONES de este mismo deporte (no con sus zonas de running), y ten en cuenta el efecto aeróbico. Si no hay con qué comparar, dilo y puntúa con prudencia.`;

/** Criterios para la nota de esfuerzo de un deporte (clave de la app). */
export function effortRules(sport: string, label: string): string {
  return `## CÓMO MEDIR EL ESFUERZO EN ${label.toUpperCase()} (para "rpe_estimado"; usa SOLO estos criterios y cita en "rpe_motivo" los datos que mandan)\n${RULES[sport] ?? FALLBACK}`;
}
