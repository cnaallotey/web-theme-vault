import { defineProject } from "vitest/config";

export default defineProject({
  // A time zone far from UTC (UTC+14) proves scheduling never uses local time.
  test: { name: "shared", environment: "node", env: { TZ: "Pacific/Kiritimati" } },
});
