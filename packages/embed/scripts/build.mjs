// Builds dist/theme.js and fails the build if it breaks the size budget.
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

if (!checkSize("dist/theme.js")) {
  console.error("[size] Embed script is over the 15 KB compressed limit. Build failed.");
  process.exit(1);
}
