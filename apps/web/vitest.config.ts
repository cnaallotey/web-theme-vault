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
        bindings: { TEST_MIGRATIONS: await readD1Migrations(join(import.meta.dirname, "../../migrations")) },
      },
    })),
  ],
  test: {
    name: "web",
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/apply-migrations.ts"],
  },
});
