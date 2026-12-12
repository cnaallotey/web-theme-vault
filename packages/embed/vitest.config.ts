import { defineProject } from "vitest/config";

export default defineProject({
  test: { name: "embed", environment: "happy-dom", setupFiles: ["test/setup.ts"] },
});
