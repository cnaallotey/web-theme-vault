// Compressed size budget for the embed script (spec: under 15 KB compressed).
// Measured with gzip level 9, the most conservative encoding a CDN will serve.
import { readFileSync } from "node:fs";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
import { fileURLToPath } from "node:url";

export const LIMIT_BYTES = 15 * 1024;

export function measure(file) {
  const raw = readFileSync(file);
  return {
    raw: raw.length,
    gzip: gzipSync(raw, { level: 9 }).length,
    brotli: brotliCompressSync(raw, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    }).length,
  };
}

/** Prints the sizes and returns false when the gzip size is over the limit. */
export function checkSize(file, limit = LIMIT_BYTES) {
  const s = measure(file);
  const kb = (n) => (n / 1024).toFixed(2) + " KB";
  const ok = s.gzip <= limit;
  console.log(
    `[size] ${file}: raw ${kb(s.raw)}, gzip ${kb(s.gzip)}, brotli ${kb(s.brotli)} ` +
      `(limit ${kb(limit)} gzip) ${ok ? "OK" : "OVER LIMIT"}`,
  );
  return ok;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] ?? "dist/theme.js";
  if (!checkSize(file)) process.exit(1);
}
