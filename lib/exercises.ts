// Catálogo de ejercicios de las pizarras. Se guarda y se muestra el nombre CORTO (como en la pizarra).
import type { BoardPart } from "./board";

export type Unit = "m" | "km" | "cal" | "reps" | "seg" | "min";

export interface Exercise {
  corto: string;       // lo que se guarda y se ve: "WB"
  nombre: string;      // nombre completo: "Wall Ball"
  alias: string[];     // otras formas de escribirlo en la pizarra
  unidad: Unit;        // unidad por defecto
  peso: boolean;       // si suele llevar peso
  grupo: "maquinas" | "peso" | "sin_peso" | "propios";
  custom?: boolean;
}

const E = (corto: string, nombre: string, unidad: Unit, peso: boolean, grupo: Exercise["grupo"], alias: string[] = []): Exercise =>
  ({ corto, nombre, unidad, peso, grupo, alias });

export const BASE_EXERCISES: Exercise[] = [
  // Carrera y máquinas
  E("RUN", "Run", "m", false, "maquinas", ["Run", "Carrera", "Correr", "Running"]),
  E("Row", "Rowing", "m", false, "maquinas", ["R", "Mts Row", "Remo", "Rower"]),
  E("Ski", "SkiErg", "m", false, "maquinas", ["Skier", "Ski Erg", "SkiErg"]),
  E("Row/Ski", "Remo o SkiErg, a elegir", "cal", false, "maquinas", ["cal", "Row / Ski", "Remo/SkiErg"]),
  E("Bike", "Assault/Echo Bike", "cal", false, "maquinas", ["Assault bike", "Echo bike", "Bici", "AB"]),
  // Con peso
  E("WB", "Wall Ball", "reps", true, "peso", ["Wall ball", "Wall balls", "WBs"]),
  E("WL saco", "Walking Lunges con saco", "m", true, "peso", ["WL sandbag", "Walking lunges con saco", "Sandbag lunges"]),
  E("WL KTB goblet", "Walking Lunges goblet con kettlebell", "m", true, "peso", ["WL goblet", "WL KTB", "Walking lunges goblet con kettlebell", "Walking lunges goblet"]),
  E("Zerch lunge", "Zercher Lunges", "m", true, "peso", ["Zercher", "Zercher lunge", "Zercher lunges"]),
  E("DL", "Deadlift", "reps", true, "peso", ["Deadlift", "Peso muerto"]),
  E("SDHP KTB", "Sumo Deadlift High Pull con kettlebell", "reps", true, "peso", ["SDHP 1 KTB", "SDHP", "Sumo deadlift high pull con kettlebell", "Sumo deadlift high pull"]),
  E("KTB swing", "Kettlebell Swing", "reps", true, "peso", ["KB swing", "Kettlebell swing", "Kettlebell swings", "Swing"]),
  E("Db Th", "Dumbbell Thrusters", "reps", true, "peso", ["Dumbell Th", "Dumbbell Th", "DB thruster", "Db thrusters", "Thrusters con mancuernas", "Thruster con mancuernas"]),
  E("Db C&J", "Dumbbell Clean & Jerk", "reps", true, "peso", ["C&J Db", "DB clean and jerk", "Clean & jerk con mancuernas", "Mancuernas clean & jerk", "Mancuerna clean & jerk"]),
  E("Db snatch", "Dumbbell Snatch", "reps", true, "peso", ["Dbs snatch", "DB snatch", "Alt db snatch", "Alternating db snatch", "Snatch con mancuernas", "Snatch con mancuerna"]),
  E("Devil press", "Devil Press (2 mancuernas)", "reps", true, "peso", ["Devil press 2 Db", "Devil press 2 mancuernas"]),
  E("Db STO", "Dumbbell Shoulder to Overhead", "reps", true, "peso", ["shto Dumbell", "STO Db", "Shoulder to overhead", "Shoulder to overhead con mancuernas", "Dumbbell shoulder to overhead"]),
  E("Farmer KTB", "Farmer Carry con kettlebells", "m", true, "peso", ["Farmer", "Farmer Dumbell", "Farmer carry", "Farmer carry con mancuernas", "Farmer carry con kettlebells"]),
  E("Ground to ov", "Ground to Overhead", "reps", true, "peso", ["G2OH", "Ground to overhead", "GTO"]),
  E("Back squat", "Back Squat", "reps", true, "peso", ["BS", "Sentadilla trasera"]),
  E("Step up plate", "Step Ups con disco", "reps", true, "peso", ["Step up", "Step ups", "Step ups con disco"]),
  E("Sled push", "Sled Push", "m", true, "peso", ["Trineo empuje", "Sled"]),
  E("Sled pull", "Sled Pull", "m", true, "peso", ["Trineo arrastre"]),
  E("Db FR lunge", "Front Rack Lunges con mancuernas", "reps", true, "peso", ["Db front rack lunges", "Db front rack lunge", "Front rack lunges", "FR lunges", "Dumbbell front rack lunges", "Zancadas front rack con mancuernas"]),
  E("Db lunge", "Lunges con mancuernas", "reps", true, "peso", ["Db lunges", "Dumbbell lunges", "Zancadas con mancuernas", "DB walking lunges"]),
  E("Db hang clean", "Dumbbell Hang Clean", "reps", true, "peso", ["Db hang clean", "DB clean", "Db clean", "Hang clean con mancuernas"]),
  E("Renegade row", "Renegade Row (remo en plancha con mancuernas)", "reps", true, "peso", ["Renegade rows", "Db plank row", "Remo renegado"]),
  E("KTB goblet squat", "Goblet Squat con kettlebell", "reps", true, "peso", ["Goblet squat", "Goblet squats", "KB goblet squat", "Sentadilla goblet"]),
  E("Thruster", "Thruster con barra", "reps", true, "peso", ["Thrusters", "Barbell thruster"]),
  E("Power clean", "Power Clean", "reps", true, "peso", ["PC", "Power cleans", "Hang power clean", "HPC"]),
  E("Push press", "Push Press", "reps", true, "peso", ["PP", "Push presses"]),
  E("Front squat", "Front Squat", "reps", true, "peso", ["FS", "Sentadilla frontal"]),
  E("OHS", "Overhead Squat", "reps", true, "peso", ["Overhead squat", "Sentadilla overhead"]),
  // Sin peso
  E("BOB", "Burpee Over the Bar", "reps", false, "sin_peso", ["Burpee ov the bar", "Burpee over the bar", "Burpees sobre la barra", "Burpees over the bar"]),
  E("BFB", "Burpee Facing Bar", "reps", false, "sin_peso", ["B. Facing bar", "B Facing bar", "Burpee facing bar", "Burpees de frente a la barra"]),
  E("BBJ", "Burpee Broad Jump", "m", false, "sin_peso", ["Burpee broad jump", "Burpee broad jumps"]),
  E("Jumping squat", "Jumping Squat", "reps", false, "sin_peso", ["Jump squat", "Sentadillas con salto", "Jumping squats"]),
  E("Push up", "Push Ups", "reps", false, "sin_peso", ["Push ups", "Flexiones"]),
  E("Sit up", "Sit Ups", "reps", false, "sin_peso", ["Sit ups", "Abdominales"]),
  E("BJ", "Box Jump", "reps", false, "sin_peso", ["Box jump", "Box jumps"]),
  E("Pull up", "Pull Ups", "reps", false, "sin_peso", ["Pull ups", "Dominadas"]),
  E("T2B", "Toes to Bar", "reps", false, "sin_peso", ["TTB", "Toes to bar"]),
  E("DU", "Double Unders", "reps", false, "sin_peso", ["Double unders", "Dobles"]),
  E("Lat BOD", "Burpee lateral sobre la mancuerna", "reps", false, "sin_peso", ["Lateral burpees over the db", "Lateral burpee over the db", "Burpees over the db", "Burpee over the dumbbell", "Lateral burpee over dumbbell", "BOD", "Lateral BOD"]),
  E("Plank band row", "Remo con banda en plancha", "reps", false, "sin_peso", ["Band row plank", "Band plank row", "Plank row band", "Plank band rows", "Remo con goma en plancha"]),
  E("Burpee", "Burpees", "reps", false, "sin_peso", ["Burpees"]),
  E("Air squat", "Air Squats (sentadilla sin peso)", "reps", false, "sin_peso", ["Air squats", "Squats", "Sentadillas"]),
  E("Lunge", "Lunges sin peso", "reps", false, "sin_peso", ["Lunges", "Walking lunges", "Zancadas", "Alternating lunges"]),
  E("HSPU", "Handstand Push Ups", "reps", false, "sin_peso", ["Handstand push ups", "Flexiones en pino"]),
  E("HR push up", "Hand Release Push Ups", "reps", false, "sin_peso", ["Hand release push ups", "HRPU"]),
  E("Dips", "Fondos (dips)", "reps", false, "sin_peso", ["Ring dips", "Bar dips", "Fondos"]),
  E("C2B", "Chest to Bar Pull Ups", "reps", false, "sin_peso", ["Chest to bar", "CTB"]),
  E("MU", "Muscle Ups", "reps", false, "sin_peso", ["Muscle up", "Muscle ups", "Bar muscle up", "Ring muscle up"]),
  E("Rope climb", "Rope Climb", "reps", false, "sin_peso", ["Rope climbs", "Subida a la cuerda"]),
  E("V up", "V-Ups", "reps", false, "sin_peso", ["V ups", "V-ups"]),
  E("Mountain climber", "Mountain Climbers", "reps", false, "sin_peso", ["Mountain climbers", "Escaladores"]),
  E("Plank", "Plancha", "seg", false, "sin_peso", ["Planks", "Plancha abdominal"]),
  E("Box step over", "Box Step Overs", "reps", false, "sin_peso", ["Step over", "Box step overs", "BSO"]),
  E("SU", "Single Unders (comba)", "reps", false, "sin_peso", ["Single unders", "Comba", "Saltos de comba"]),
  E("Shuttle run", "Shuttle Run (ida y vuelta)", "m", false, "sin_peso", ["Shuttle runs", "Shuttle"]),
  E("Bear crawl", "Bear Crawl", "m", false, "sin_peso", ["Bear crawls", "Paso de oso"]),
];

export const GROUP_LABEL: Record<Exercise["grupo"], string> = {
  maquinas: "Carrera y máquinas",
  peso: "Con peso",
  sin_peso: "Sin peso",
  propios: "Tus ejercicios",
};

/** Normaliza para comparar: minúsculas, sin tildes ni signos. */
export const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9/]+/g, " ").replace(/\s*\/\s*/g, "/").trim();

/** Une el catálogo base con los ejercicios propios (un propio con el mismo corto sustituye al base). */
export function mergeCatalog(custom: Exercise[] | null | undefined): Exercise[] {
  const own = (custom ?? []).map((x) => ({ ...x, grupo: "propios" as const, custom: true }));
  const taken = new Set(own.map((x) => norm(x.corto)));
  return [...BASE_EXERCISES.filter((x) => !taken.has(norm(x.corto))), ...own];
}

export function findExercise(list: Exercise[], text: string | null | undefined): Exercise | null {
  const t = norm(text ?? "");
  if (!t) return null;
  return list.find((x) => norm(x.corto) === t)
    ?? list.find((x) => norm(x.nombre) === t || x.alias.some((a) => norm(a) === t))
    ?? null;
}

/** Busca para el desplegable: por corto, nombre o alias. */
export function searchExercises(list: Exercise[], q: string): Exercise[] {
  const t = norm(q);
  if (!t) return list;
  const starts: Exercise[] = [], contains: Exercise[] = [];
  for (const x of list) {
    const keys = [x.corto, x.nombre, ...x.alias].map(norm);
    if (keys.some((k) => k.startsWith(t))) starts.push(x);
    else if (keys.some((k) => k.includes(t))) contains.push(x);
  }
  return [...starts, ...contains];
}

/** Pasa los nombres reconocidos a su forma corta. Lo no reconocido se queda tal cual. */
export function canonicalizeParts(parts: BoardPart[], list: Exercise[]): BoardPart[] {
  return parts.map((p) => ({
    ...p,
    grupos: p.grupos.map((g) => ({
      lineas: g.lineas.map((l) => {
        const ex = findExercise(list, l.ejercicio);
        return ex ? { ...l, ejercicio: ex.corto, unidad: l.unidad || ex.unidad } : l;
      }),
    })),
  }));
}

/** Lista para la IA que lee la pizarra. */
export function catalogForPrompt(list: Exercise[]): string {
  return list.map((x) => `- "${x.corto}" = ${x.nombre}${x.alias.length ? ` (en la pizarra puede aparecer como: ${x.alias.join(", ")})` : ""} · unidad habitual: ${x.unidad}${x.peso ? " · lleva peso" : ""}`).join("\n");
}

/** Glosario compacto para el entrenador (solo los ejercicios que aparecen). */
export function glossaryFor(parts: BoardPart[][], list: Exercise[]): string {
  const used = new Map<string, string>();
  for (const ps of parts) for (const p of ps) for (const g of p.grupos) for (const l of g.lineas) {
    const ex = findExercise(list, l.ejercicio);
    if (ex && norm(ex.corto) !== norm(ex.nombre)) used.set(ex.corto, ex.nombre);
  }
  return [...used.entries()].map(([c, n]) => `${c} = ${n}`).join("; ");
}

const UNIT_SET: Unit[] = ["m", "km", "cal", "reps", "seg", "min"];

/** Limpia un ejercicio nuevo que llega desde la app. */
export function sanitizeExercise(input: unknown): Exercise | null {
  const o = (input ?? {}) as Record<string, unknown>;
  const s = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const corto = s(o.corto, 30);
  if (!corto) return null;
  const unidad = UNIT_SET.includes(o.unidad as Unit) ? (o.unidad as Unit) : "reps";
  return { corto, nombre: s(o.nombre, 60) || corto, alias: [], unidad, peso: !!o.peso, grupo: "propios", custom: true };
}
