import { defineProject } from "vitest/config";

// Checks for the platform integrations (Dec 12): the WordPress plugin and the
// Shopify app's theme extension. They run in Node, outside the Workers runtime,
// because they read the integration files and run PHP when it is installed.
export default defineProject({
  test: {
    name: "integrations",
    include: ["test/**/*.test.ts"],
    environment: "node",
  },
});
