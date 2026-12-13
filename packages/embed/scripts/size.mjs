// Compressed size budgets: theme.js under 15 KB (spec), the ornament engine,
// loaded only by themes with ornaments, under 10 KB, and the effects, loaded
// only by themes with an effect, under 6 KB, the popup, under 6 KB, and the
// click-to-pick bar, loaded only on pick-mode preview links, under 6 KB.
// Measured with gzip level 9, the most conservative encoding a CDN will serve.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
import { fileURLToPath } from "node:url";

export const LIMIT_BYTES = 15 * 1024;
export const ORNAMENTS_LIMIT_BYTES = 10 * 1024;
export const EFFECTS_LIMIT_BYTES = 6 * 1024;
export const POPUP_LIMIT_BYTES = 6 * 1024;
export const PICKER_LIMIT_BYTES = 6 * 1024;
// The scan bar for theme suggestions (Dec 12), loaded only on scan preview links.
export const SCAN_LIMIT_BYTES = 6 * 1024;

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
  let ok = checkSize(file);
  const dir = file.slice(0, file.lastIndexOf("/") + 1) || "./";
  for (const f of readdirSync(dir)) {
    if (/^ornaments\.[0-9a-f]+\.js$/.test(f)) ok = checkSize(dir + f, ORNAMENTS_LIMIT_BYTES) && ok;
    if (/^effects\.[0-9a-f]+\.js$/.test(f)) ok = checkSize(dir + f, EFFECTS_LIMIT_BYTES) && ok;
    if (/^popup\.[0-9a-f]+\.js$/.test(f)) ok = checkSize(dir + f, POPUP_LIMIT_BYTES) && ok;
    if (/^picker\.[0-9a-f]+\.js$/.test(f)) ok = checkSize(dir + f, PICKER_LIMIT_BYTES) && ok;
  }
  if (!ok) process.exit(1);
}
