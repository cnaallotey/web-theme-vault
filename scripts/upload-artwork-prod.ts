/**
 * Uploads theme artwork (themes/artwork/**) to the PRODUCTION R2 bucket used by
 * https://themejs-cdn.clientra.tech/v1/assets/:key. Only SVG, PNG, JPEG, WebP
 * and GIF files, with keys the Delivery Worker accepts. Safe to re-run.
 *
 *   npm run artwork:upload:prod
 */
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { isAssetKey } from "../packages/shared/src/index";

const root = resolve(import.meta.dirname, "..");
const artworkDir = join(root, "themes/artwork");
const BUCKET = "themejs-artwork";
const TYPES: Record<string, string> = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

let count = 0;
for (const file of walk(artworkDir)) {
  const key = relative(artworkDir, file).split("\\").join("/");
  const type = TYPES[key.slice(key.lastIndexOf(".") + 1).toLowerCase()];
  if (!type || !isAssetKey(key)) {
    console.warn(`Skipped ${key}: not an artwork file the Delivery Worker serves.`);
    continue;
  }
  execFileSync("npx", ["wrangler", "r2", "object", "put", `${BUCKET}/${key}`, "--file", file, "--content-type", type, "--remote"], {
    cwd: join(root, "apps/delivery"),
    stdio: "inherit",
  });
  count++;
}
console.log(`\nUploaded ${count} artwork file(s) to ${BUCKET}.`);
