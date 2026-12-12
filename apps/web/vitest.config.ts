import { join } from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineProject } from "vitest/config";

// Unit tests for the server data layer, run inside the Workers runtime with
// isolated local D1 and KV. The Next.js app itself is not loaded here.
export default defineProject({
  plugins: [
    cloudflareTest(async () => ({
      miniflare: {
        compatibilityDate: "2026-12-05",
        compatibilityFlags: ["nodejs_compat"],
        d1Databases: ["DB"],
        kvNamespaces: ["CONFIG_KV"],
        r2Buckets: ["ARTWORK"],
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations(join(import.meta.dirname, "../../migrations")),
          // DELIVERY_ORIGIN as in wrangler.jsonc "vars", for branded email logos (Dec 12).
          DELIVERY_ORIGIN: "https://cdn.example.test",
          // Test-only keys for the Shopify app routes (Dec 12).
          APP_ORIGIN: "https://app.example.test",
          SHOPIFY_API_KEY: "test-shopify-key",
          SHOPIFY_API_SECRET: "test-shopify-secret",
        },
      },
    })),
  ],
  test: {
    name: "web",
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/apply-migrations.ts"],
  },
});
