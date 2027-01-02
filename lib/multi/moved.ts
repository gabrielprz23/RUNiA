// Las copias que se montaron antes de que la app fuera para varias personas. Solo sirven ya para llevarse los datos.
const OLD: string[] = ["runia-jaime.vercel.app", "runia-ernesto.vercel.app"];
/** La dirección de la app. Para cambiarla: añadirla antes en Vercel (Settings → Domains), y la anterior pasa a OLD_HOMES. */
export const HOME = "https://haire-run.vercel.app";
const OLD_HOMES = ["ru-ni-a.vercel.app"];
/** Ha entrado por la dirección antigua. (Solo cuentan las páginas: la sincronización puede seguir llamando ahí.) */
export const isOldHome = (host: string | null) => OLD_HOMES.includes(host ?? "") || (!!process.env.RUNIA_DIRECCION_ANTIGUA && host === process.env.RUNIA_DIRECCION_ANTIGUA);
export const isOldCopy = () => process.env.RUNIA_COPIA_ANTIGUA === "1" || OLD.includes(process.env.VERCEL_PROJECT_PRODUCTION_URL || "");
/** Dónde está la app buena (en las pruebas, otra dirección). */
export const homeUrl = () => (process.env.RUNIA_CASA || HOME).replace(/\/$/, "");
