/**
 * Publishes the landing page's try-outs (one config per built-in theme, see
 * apps/web/lib/server/tryout.ts) ahead of time, so the first visitor to pick a
 * theme never waits for KV to spread a fresh write. The landing page still
 * writes a missing or stale one itself; this just gets there first.
 * Re-run after changing a built-in theme, next to the theme migration.
 *
 *   npm run tryouts:local     local KV in .wrangler/state
 *   npm run tryouts:prod      PRODUCTION KV (asks nothing: only run it when deploying)
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkTheme, siteConfigKey, validateSiteConfig } from "../packages/shared/src/index";
import { tryoutConfig } from "../apps/web/lib/server/tryout";

const root = resolve(import.meta.dirname, "..");
const prod = process.argv.includes("--prod");
const where = prod ? ["--env", "production", "--remote"] : ["--local", "--persist-to", join(root, ".wrangler/state")];

const files = readdirSync(join(root, "themes")).filter((f) => f.endsWith(".json")).sort();
for (const file of files) {
  const t = JSON.parse(readFileSync(join(root, "themes", file), "utf8"));
  const theme = checkTheme(t.document, file);
  if (!theme.ok) throw new Error(`${file} is invalid:\n  ${theme.errors.join("\n  ")}`);
  const config = validateSiteConfig(tryoutConfig(t.id, theme.value));
  if (!config.ok) throw new Error(`${file}: try-out config is invalid:\n  ${config.errors.join("\n  ")}`);
  execFileSync("npx", ["wrangler", "kv", "key", "put", "--binding", "CONFIG_KV", siteConfigKey(config.value.siteId), JSON.stringify(config.value), ...where], {
    cwd: join(root, "apps/delivery"),
    stdio: "inherit",
  });
}
console.log(`\nPublished ${files.length} try-out(s) to ${prod ? "PRODUCTION" : "local"} KV.`);
