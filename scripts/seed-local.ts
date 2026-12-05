/**
 * Loads the hand-written demo config into LOCAL KV and the placeholder artwork
 * into LOCAL R2, in the shared .wrangler/state folder. Never touches Cloudflare.
 *
 *   npm run seed:local                     uses demo/site-config.json
 *   npm run seed:local -- path/to/config.json
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { siteConfigKey, validateSiteConfig } from "../packages/shared/src/index";

const root = resolve(import.meta.dirname, "..");
const delivery = join(root, "apps/delivery");
const state = join(root, ".wrangler/state");
const configPath = resolve(process.argv[2] ?? join(root, "demo/site-config.json"));

const result = validateSiteConfig(JSON.parse(readFileSync(configPath, "utf8")));
if (!result.ok) {
  console.error(`Config is invalid, nothing written:\n  ${result.errors.join("\n  ")}`);
  process.exit(1);
}

const wrangler = (args: string[]) =>
  execFileSync("npx", ["wrangler", ...args, "--local", "--persist-to", state], { cwd: delivery, stdio: "inherit" });

wrangler(["kv", "key", "put", "--binding", "CONFIG_KV", siteConfigKey(result.value.siteId), JSON.stringify(result.value)]);

const artworkDir = join(root, "themes/artwork");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
for (const file of walk(artworkDir)) {
  const key = relative(artworkDir, file).split("\\").join("/");
  wrangler(["r2", "object", "put", `theme-artwork-local/${key}`, "--file", file]);
}

console.log(`\nSeeded site ${result.value.siteId} with ${result.value.campaigns.length} campaign(s).`);
