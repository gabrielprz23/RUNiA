// Catálogo de relojes: cómo se conecta cada marca y qué se puede esperar de ella. Sin dependencias de servidor.
// Garmin va directo; el resto, a través de Intervals.icu. Revisado en enero de 2027 con las guías de Intervals.icu y su foro.
// En los pasos: **negrita** y [texto](enlace).
export type Gets = "si" | "parcial" | "no";
export interface Watch {
  id: string; name: string;
  /** Sesiones del plan en la muñeca, sueño y pulso en reposo, y entrenos hechos. */
  entrenos: Gets; recuperacion: Gets; sesiones: Gets;
  /** Lo que hay que hacer antes de copiar las claves de Intervals.icu (o todo, en Garmin). */
  steps: string[];
  note?: string;
}

const CUENTA = "Crea una cuenta gratuita en [intervals.icu](https://intervals.icu).";
const conecta = (caja: string, login: string) => `En Intervals.icu, abre **Settings → Connections**, pulsa **Connect** en **${caja}** y entra con tu cuenta de ${login}. Acepta todos los permisos.`;
const SUBIR = "En esa misma caja, marca **Upload planned workouts**: sin esa casilla, las sesiones no salen hacia el reloj.";

export const WATCHES: Watch[] = [
  { id: "garmin", name: "Garmin", entrenos: "si", recuperacion: "si", sesiones: "si",
    steps: ["Entra en [connect.garmin.com](https://connect.garmin.com), preferiblemente desde un ordenador.", "Busca **Personal API Key** y pulsa **Create Key**.", "Selecciona 1 año de caducidad y copia la clave. Solo se muestra una vez."],
    note: "Para recibir las sesiones en el reloj, conecta después el envío, que aparecerá más abajo." },
  { id: "apple", name: "Apple Watch", entrenos: "si", recuperacion: "si", sesiones: "si",
    steps: [CUENTA, "Instala en el iPhone la app gratuita **Intervals.icu Companion** y entra con esa cuenta.", "Permite el acceso a **Salud** y activa el envío de entrenos, los datos de salud y los entrenos planificados."],
    note: "Las sesiones aparecen en la app Entreno del reloj. Abre Companion de vez en cuando: es cuando se actualizan." },
  { id: "coros", name: "Coros", entrenos: "si", recuperacion: "si", sesiones: "si", steps: [CUENTA, conecta("COROS", "Coros"), SUBIR], note: "Llegan las sesiones de los próximos siete días." },
  { id: "suunto", name: "Suunto", entrenos: "si", recuperacion: "si", sesiones: "si", steps: [CUENTA, conecta("Suunto", "Suunto"), SUBIR],
    note: "Las sesiones llegan como guías de SuuntoPlus. Los modelos Spartan y Suunto 7 no las admiten." },
  { id: "amazfit", name: "Amazfit", entrenos: "si", recuperacion: "si", sesiones: "parcial", steps: [CUENTA, conecta("Amazfit", "Zepp"), "En esa misma caja, activa los datos de salud y, si tu modelo lo admite, **Upload planned workouts**."],
    note: "Las sesiones están confirmadas en T-Rex 3 Pro y Balance 2. Abre la app Zepp para que pasen al reloj. En otros modelos se consultan aquí." },
  { id: "huawei", name: "Huawei", entrenos: "si", recuperacion: "si", sesiones: "parcial", steps: [CUENTA, conecta("HUAWEI Health", "Huawei"), "En la app **Huawei Health**, abre **Yo → Servicios de terceros** y comprueba que **Health Service Kit** está vinculado.", SUBIR],
    note: "Solo llega la siguiente sesión de carrera. En el reloj está en Carrera al aire libre → Cursos → Personalizados." },
  { id: "polar", name: "Polar", entrenos: "si", recuperacion: "si", sesiones: "no", steps: [CUENTA, conecta("Polar", "Polar Flow")],
    note: "Polar no admite sesiones de otras apps: se consultan aquí antes de salir." },
  { id: "samsung", name: "Samsung", entrenos: "parcial", recuperacion: "parcial", sesiones: "no", steps: [CUENTA, "Instala en el móvil la app **Health Sync** (de pago tras la prueba).", "Elige **Samsung Health** como origen e **Intervals.icu** como destino, y activa las actividades."],
    note: "No hay conexión directa. Comprueba con un entreno que llegan los datos antes de pagar la app." },
  { id: "fitbit", name: "Fitbit y Pixel", entrenos: "parcial", recuperacion: "parcial", sesiones: "no", steps: [CUENTA, "Instala en el móvil una app puente que envíe tus actividades a **Intervals.icu**, como **Health Sync**.", "Elige tu app de salud como origen e **Intervals.icu** como destino."],
    note: "No hay conexión directa. Comprueba con un entreno que llegan los datos antes de pagar la app." },
  { id: "otra", name: "Otra marca", entrenos: "parcial", recuperacion: "parcial", sesiones: "parcial", steps: [CUENTA, "En **Settings → Connections**, busca la app de tu reloj y conéctala.", "Si tiene la casilla **Upload planned workouts**, márcala."],
    note: "Si tu marca no aparece en esa lista, todavía no es compatible." },
];
export const CLAVES_ICU = "En Intervals.icu, abre **Settings → Developer Settings**, copia tu **Athlete ID** y crea una **API Key**.";
export const findWatch = (id: unknown): Watch | null => WATCHES.find((w) => w.id === id) ?? null;
