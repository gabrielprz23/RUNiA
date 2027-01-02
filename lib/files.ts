/** Los primeros bytes de cada tipo de archivo: así un archivo no puede pasar por foto solo por el nombre. */
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.toString("latin1", 0, 8) === "\x89PNG\r\n\x1a\n",
  "image/webp": (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  "application/pdf": (b) => b.toString("latin1").includes("%PDF-"),
};
export function isRealFile(mimeType: unknown, base64: string): boolean {
  const test = typeof mimeType === "string" && Object.hasOwn(MAGIC, mimeType) ? MAGIC[mimeType] : null;
  return !!test && test(Buffer.from(base64.slice(0, 1368), "base64"));
}
/** Miniatura para guardar: una foto de verdad y sin pasarse de tamaño; si no, ninguna. */
export function safeThumb(v: unknown, max: number): string | null {
  const m = typeof v === "string" && v.length <= max ? v.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/) : null;
  return m && isRealFile(m[1], m[2]) ? (v as string) : null;
}
