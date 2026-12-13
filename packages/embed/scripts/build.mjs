// Builds dist/: theme.js, the ornament engine (ornaments.<hash>.js) and its
// art, the particle effects (effects.<hash>.js), the popup (popup.<hash>.js)
// the click-to-pick bar (picker.<hash>.js), the scan bar for suggestions (scan.<hash>.js) and the web fonts. Fails the build if any
// script breaks its size budget.
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { FONT_FILES } from "./fonts.mjs";
import { checkSize, EFFECTS_LIMIT_BYTES, LIMIT_BYTES, ORNAMENTS_LIMIT_BYTES, PICKER_LIMIT_BYTES, POPUP_LIMIT_BYTES, SCAN_LIMIT_BYTES } from "./size.mjs";

const common = {
  bundle: true,
  format: "iife",
  minify: true,
  target: ["es2018"],
  legalComments: "none",
  logLevel: "warning",
};

// 1. The optional parts. Each name carries a content hash, so it can be cached
//    for a year, and theme.js loads it with Subresource Integrity.
async function part(name, entry) {
  const out = await build({ ...common, entryPoints: [entry], write: false });
  const code = out.outputFiles[0].contents;
  const file = `${name}.${createHash("sha256").update(code).digest("hex").slice(0, 12)}.js`;
  for (const old of readdirSync("dist", { withFileTypes: true })) {
    if (new RegExp(`^${name}\\.[0-9a-f]+\\.js$`).test(old.name)) rmSync(`dist/${old.name}`);
  }
  writeFileSync(`dist/${file}`, code);
  return { file, sri: `sha384-${createHash("sha384").update(code).digest("base64")}` };
}
const engine = await part("ornaments", "src/ornaments/main.ts");
const effects = await part("effects", "src/effects/main.ts");
const popup = await part("popup", "src/popup/main.ts");
const picker = await part("picker", "src/picker/main.ts");
const scan = await part("scan", "src/picker/scan-main.ts");

// 2. theme.js, told which files to load.
await build({
  ...common,
  entryPoints: ["src/main.ts"],
  outfile: "dist/theme.js",
  define: {
    __ORNAMENTS_FILE__: JSON.stringify(engine.file),
    __ORNAMENTS_SRI__: JSON.stringify(engine.sri),
    __EFFECTS_FILE__: JSON.stringify(effects.file),
    __EFFECTS_SRI__: JSON.stringify(effects.sri),
    __POPUP_FILE__: JSON.stringify(popup.file),
    __POPUP_SRI__: JSON.stringify(popup.sri),
    __PICKER_FILE__: JSON.stringify(picker.file),
    __PICKER_SRI__: JSON.stringify(picker.sri),
    __SCAN_FILE__: JSON.stringify(scan.file),
    __SCAN_SRI__: JSON.stringify(scan.sri),
  },
});

// 3. Ornament art: one single-colour SVG per layer, used as CSS masks.
rmSync("dist/art", { recursive: true, force: true });
cpSync("art", "dist/art", { recursive: true });

// 4. Web fonts, served from here so visitors' browsers contact no font service.
rmSync("dist/fonts", { recursive: true, force: true });
mkdirSync("dist/fonts");
for (const [id, files] of Object.entries(FONT_FILES)) {
  for (const [name, path] of Object.entries(files)) copyFileSync(path, `dist/fonts/${id}-${name}.woff2`);
}

// Cache headers for Workers static assets. A short max-age lets a fixed script
// reach every site quickly; stale-while-revalidate keeps it instant for visitors.
// The engine and art are fetched cross-origin with CORS (integrity, CSS masks).
writeFileSync(
  "dist/_headers",
  [
    "/theme.js",
    "  Cache-Control: public, max-age=300, stale-while-revalidate=86400",
    "  X-Content-Type-Options: nosniff",
    "  Cross-Origin-Resource-Policy: cross-origin",
    "",
    ...["/ornaments.*", "/effects.*", "/popup.*", "/picker.*", "/scan.*"].flatMap((path) => [
      path,
      "  Cache-Control: public, max-age=31536000, immutable",
      "  X-Content-Type-Options: nosniff",
      "  Cross-Origin-Resource-Policy: cross-origin",
      "  Access-Control-Allow-Origin: *",
      "",
    ]),
    "/fonts/*",
    "  Cache-Control: public, max-age=2592000, stale-while-revalidate=604800",
    "  X-Content-Type-Options: nosniff",
    "  Cross-Origin-Resource-Policy: cross-origin",
    "  Access-Control-Allow-Origin: *",
    "",
    "/art/*",
    "  Cache-Control: public, max-age=86400, stale-while-revalidate=604800",
    "  X-Content-Type-Options: nosniff",
    "  Cross-Origin-Resource-Policy: cross-origin",
    "  Access-Control-Allow-Origin: *",
    "  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "",
  ].join("\n"),
);

const themeOk = checkSize("dist/theme.js", LIMIT_BYTES);
const engineOk = checkSize(`dist/${engine.file}`, ORNAMENTS_LIMIT_BYTES);
const effectsOk = checkSize(`dist/${effects.file}`, EFFECTS_LIMIT_BYTES);
const popupOk = checkSize(`dist/${popup.file}`, POPUP_LIMIT_BYTES);
const pickerOk = checkSize(`dist/${picker.file}`, PICKER_LIMIT_BYTES);
const scanOk = checkSize(`dist/${scan.file}`, SCAN_LIMIT_BYTES);
if (!themeOk || !engineOk || !effectsOk || !popupOk || !pickerOk || !scanOk) {
  console.error("[size] Over the compressed limit (theme.js 15 KB, ornament engine 10 KB, effects 6 KB, popup 6 KB, picker 6 KB, scan 6 KB). Build failed.");
  process.exit(1);
}
