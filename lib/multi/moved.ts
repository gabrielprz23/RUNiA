// Las copias que se montaron antes de que la app fuera para varias personas. Solo sirven ya para llevarse los datos.
const OLD: string[] = ["runia-jaime.vercel.app", "runia-ernesto.vercel.app"];
export const HOME = "https://ru-ni-a.vercel.app";
export const isOldCopy = () => process.env.RUNIA_COPIA_ANTIGUA === "1" || OLD.includes(process.env.VERCEL_PROJECT_PRODUCTION_URL || "");
/** Dónde está la app buena (en las pruebas, otra dirección). */
export const homeUrl = () => (process.env.RUNIA_CASA || HOME).replace(/\/$/, "");
