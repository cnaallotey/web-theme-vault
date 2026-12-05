import { join } from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineProject } from "vitest/config";

// Runs tests inside the Workers runtime with isolated local KV, R2, D1 and rate limiter.
export default defineProject({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: { TEST_MIGRATIONS: await readD1Migrations(join(import.meta.dirname, "../../migrations")) },
      },
    })),
  ],
  test: { name: "delivery", setupFiles: ["./test/apply-migrations.ts"] },
});
