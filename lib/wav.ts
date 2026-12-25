// Audio del micrófono → WAV mono de 16 kHz (lo que entiende la IA), en trozos que quepan en una subida.
export const WAV_RATE = 16000;
const CHUNK_S = 110; // ~3,5 MB; el servidor admite unos 4,5 MB

/** Baja la frecuencia a 16 kHz haciendo la media de cada ventana (si ya viene a 16 kHz, no toca nada). */
export function resample(x: Float32Array, from: number, to = WAV_RATE): Float32Array {
  if (from === to) return x;
  const k = from / to, out = new Float32Array(Math.floor(x.length / k));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * k), b = Math.max(a + 1, Math.min(x.length, Math.floor((i + 1) * k)));
    let s = 0;
    for (let j = a; j < b; j++) s += x[j];
    out[i] = s / (b - a);
  }
  return out;
}

/** Corta el audio largo por el momento más silencioso de los últimos 10 s de cada trozo, para no partir palabras. */
export function splitQuiet(x: Float32Array, rate = WAV_RATE, maxS = CHUNK_S): Float32Array[] {
  const out: Float32Array[] = [], max = maxS * rate, win = Math.round(rate * 0.2);
  let at = 0;
  while (x.length - at > max) {
    let cut = at + max, low = Infinity;
    for (let i = at + max - 10 * rate; i + win <= at + max; i += win) {
      let e = 0;
      for (let j = i; j < i + win; j++) e += x[j] * x[j];
      if (e < low) { low = e; cut = i + (win >> 1); }
    }
    out.push(x.subarray(at, cut));
    at = cut;
  }
  out.push(x.subarray(at));
  return out;
}

/** ¿Se oye algo? (para no transcribir un silencio) */
export function hasSound(x: Float32Array, rate = WAV_RATE): boolean {
  const win = Math.round(rate * 0.1);
  let loud = 0;
  for (let i = 0; i + win <= x.length; i += win) {
    let e = 0;
    for (let j = i; j < i + win; j++) e += x[j] * x[j];
    if (Math.sqrt(e / win) > 0.004 && ++loud >= 2) return true;
  }
  return false;
}

export function encodeWav(x: Float32Array, rate = WAV_RATE): ArrayBuffer {
  const buf = new ArrayBuffer(44 + x.length * 2), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); str(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) { const s = Math.max(-1, Math.min(1, x[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return buf;
}
