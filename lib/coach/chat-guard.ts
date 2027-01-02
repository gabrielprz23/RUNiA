// Comprobaciones del chat que no dependen de la IA.

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9ñ¿?\s]/g, " ").replace(/\s+/g, " ").trim();
const POLITE = new Set("vale ok oki okey okay genial gracias muchas mil muchisimas perfecto perfe guay bien muy estupendo de acuerdo entendido top crack venga recibido jefe maquina fiera grande buenisimo fenomenal super hasta luego manana pronto buenas noches tardes buen dia adios un abrazo saludos si ya esta todo claro oido por tu ayuda".split(" "));
const CLOSING = /gracias|genial|perfe|guay|vale|ok|entendido|acuerdo|recibido|estupendo|fenomenal|hasta|buenas|adios|top|crack|claro|oido|venga/;

/** «Genial, gracias»: no pide nada. Si el entrenador acababa de preguntar algo, un «vale» sí es una respuesta. */
export function isCourtesy(text: string, previous: string | null, pending = false): boolean {
  if (pending || /\?/.test(previous ?? "")) return false;
  const t = plain(text);
  if (!t) return /\p{Extended_Pictographic}/u.test(text); // solo un emoji
  return t.length <= 60 && !/[?¿]/.test(t) && CLOSING.test(t) && t.split(" ").every((w) => POLITE.has(w));
}

/** ¿Es la misma respuesta con otras palabras de relleno? */
export function sameReply(a: string, b: string | null): boolean {
  if (!b) return false;
  const words = (s: string) => new Set(plain(s).split(" ").filter((w) => w.length > 3));
  const x = words(a), y = words(b);
  if (Math.min(x.size, y.size) < 6) return plain(a) === plain(b);
  const common = [...x].filter((w) => y.has(w)).length;
  return common / (x.size + y.size - common) >= 0.55;
}

/** ¿Da por hecho un cambio en el plan? («te lo he movido al domingo», «queda quitado») */
export const claimsChange = (reply: string) => /^(hecho|quitad[oa]|movid[oa]|cambiad[oa]|anadid[oa]|eliminad[oa])\b|\b(te )?(lo|la|los|las|te|ya)? ?(he (movido|cambiado|quitado|eliminado|anadido|puesto|creado|ajustado|pasado|reorganizado|adaptado)|(muevo|cambio|quito|elimino|anado|paso|ajusto|reorganizo) (el|la|los|las|tu|al|a|un|una|otra|otro)|queda (movid|cambiad|quitad|para el|el plan asi)|plan (actualizado|ajustado|cambiado))/.test(plain(reply)) && !/\?\s*$/.test(reply.trim());
