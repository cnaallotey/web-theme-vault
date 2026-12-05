import { describe, expect, it } from "vitest";
import { installStatus, timeAgo } from "../lib/install-status";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

describe("installStatus", () => {
  it("is never seen without a timestamp", () => {
    expect(installStatus(null, NOW)).toEqual({ kind: "never" });
    expect(installStatus("not a date", NOW)).toEqual({ kind: "never" });
  });

  it("reports how long ago the script was seen", () => {
    expect(installStatus(ago(30_000), NOW)).toEqual({ kind: "seen", ago: "just now" });
    expect(installStatus(ago(10 * MIN), NOW)).toEqual({ kind: "seen", ago: "10 minutes ago" });
    expect(installStatus(ago(60 * MIN), NOW)).toEqual({ kind: "seen", ago: "1 hour ago" });
    expect(installStatus(ago(6 * DAY), NOW)).toEqual({ kind: "seen", ago: "6 days ago" });
  });

  it("flags a site not seen for 7 days or more", () => {
    expect(installStatus(ago(7 * DAY), NOW)).toEqual({ kind: "stale", days: 7 });
    expect(installStatus(ago(40 * DAY), NOW)).toEqual({ kind: "stale", days: 40 });
  });

  it("treats a timestamp slightly in the future as just now", () => {
    expect(installStatus(new Date(NOW + 5000).toISOString(), NOW)).toEqual({ kind: "seen", ago: "just now" });
  });

  it("uses singular units", () => {
    expect(timeAgo(2 * MIN)).toBe("2 minutes ago");
    expect(timeAgo(DAY)).toBe("1 day ago");
  });
});
