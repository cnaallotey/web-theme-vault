import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*", "apps/delivery", "apps/web", "integrations"],
  },
});
