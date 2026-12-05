import { describe, expect, it } from "vitest";
import { activeCampaign, hasPendingCampaign, isActiveAt } from "../src/index";

const xmas = { id: "x", startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" };
const ny = { id: "n", startsAt: "2026-12-27T00:00:00Z", endsAt: "2027-01-02T00:00:00Z" };
const at = (iso: string) => Date.parse(iso);

describe("scheduling", () => {
  it("runs in a time zone far from UTC", () => {
    expect(new Date(Date.UTC(2026, 11, 1)).getTimezoneOffset()).toBe(-14 * 60);
  });

  it("starts exactly at startsAt and ends exactly at endsAt", () => {
    expect(isActiveAt(xmas, at("2026-11-30T23:59:59.999Z"))).toBe(false);
    expect(isActiveAt(xmas, at("2026-12-01T00:00:00Z"))).toBe(true);
    expect(isActiveAt(xmas, at("2026-12-26T23:59:59.999Z"))).toBe(true);
    expect(isActiveAt(xmas, at("2026-12-27T00:00:00Z"))).toBe(false);
  });

  it("uses UTC, not the visitor's local date", () => {
    // 2026-12-01 local in UTC+14 is still Nov 30 in UTC: not yet live.
    const localMidnight = new Date(2026, 11, 1).getTime();
    expect(isActiveAt(xmas, localMidnight)).toBe(false);
  });

  it("hands over between back-to-back campaigns without a gap", () => {
    expect(activeCampaign([xmas, ny], at("2026-12-26T23:59:59Z"))?.id).toBe("x");
    expect(activeCampaign([xmas, ny], at("2026-12-27T00:00:00Z"))?.id).toBe("n");
    expect(activeCampaign([xmas, ny], at("2027-01-02T00:00:00Z"))).toBeNull();
    expect(activeCampaign([], at("2026-12-10T00:00:00Z"))).toBeNull();
  });

  it("knows when nothing is left to schedule", () => {
    expect(hasPendingCampaign([xmas, ny], at("2026-11-01T00:00:00Z"))).toBe(true);
    expect(hasPendingCampaign([xmas, ny], at("2027-01-01T00:00:00Z"))).toBe(true);
    expect(hasPendingCampaign([xmas, ny], at("2027-01-02T00:00:00Z"))).toBe(false);
  });
});
