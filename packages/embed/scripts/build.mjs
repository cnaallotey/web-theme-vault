// Builds dist/theme.js and fails the build if it breaks the size budget.
import { writeFileSync } from "node:fs";
import { build } from "esbuild";
import { checkSize } from "./size.mjs";

await build({
  entryPoints: ["src/main.ts"],
  outfile: "dist/theme.js",
  bundle: true,
  format: "iife",
  minify: true,
  target: ["es2018"],
  legalComments: "none",
  logLevel: "warning",
});

// Cache headers for Workers static assets. A short max-age lets a fixed script
// reach every site quickly; stale-while-revalidate keeps it instant for visitors.
writeFileSync(
  "dist/_headers",
  [
    "/theme.js",
    "  Cache-Control: public, max-age=300, stale-while-revalidate=86400",
    "  X-Content-Type-Options: nosniff",
    "  Cross-Origin-Resource-Policy: cross-origin",
    "",
  ].join("\n"),
);

if (!checkSize("dist/theme.js")) {
  console.error("[size] Embed script is over the 15 KB compressed limit. Build failed.");
  process.exit(1);
}
