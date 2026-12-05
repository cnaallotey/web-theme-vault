// Builds dist/: theme.js, the ornament engine (ornaments.<hash>.js) and its art.
// Fails the build if either script breaks its size budget.
import { createHash } from "node:crypto";
import { cpSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { checkSize, LIMIT_BYTES, ORNAMENTS_LIMIT_BYTES } from "./size.mjs";

const common = {
  bundle: true,
  format: "iife",
  minify: true,
  target: ["es2018"],
  legalComments: "none",
  logLevel: "warning",
};

// 1. The ornament engine. Its name carries a content hash, so it can be cached
//    for a year, and theme.js loads it with Subresource Integrity.
const engine = await build({ ...common, entryPoints: ["src/ornaments/main.ts"], write: false });
const code = engine.outputFiles[0].contents;
const file = `ornaments.${createHash("sha256").update(code).digest("hex").slice(0, 12)}.js`;
const sri = `sha384-${createHash("sha384").update(code).digest("base64")}`;
for (const old of readdirSync("dist", { withFileTypes: true })) {
  if (/^ornaments\.[0-9a-f]+\.js$/.test(old.name)) rmSync(`dist/${old.name}`);
}
writeFileSync(`dist/${file}`, code);

// 2. theme.js, told which engine file to load.
await build({
  ...common,
  entryPoints: ["src/main.ts"],
  outfile: "dist/theme.js",
  define: { __ORNAMENTS_FILE__: JSON.stringify(file), __ORNAMENTS_SRI__: JSON.stringify(sri) },
});

// 3. Ornament art: one single-colour SVG per layer, used as CSS masks.
rmSync("dist/art", { recursive: true, force: true });
cpSync("art", "dist/art", { recursive: true });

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
    "/ornaments.*",
    "  Cache-Control: public, max-age=31536000, immutable",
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
const engineOk = checkSize(`dist/${file}`, ORNAMENTS_LIMIT_BYTES);
if (!themeOk || !engineOk) {
  console.error("[size] Over the compressed limit (theme.js 15 KB, ornament engine 10 KB). Build failed.");
  process.exit(1);
}
