import { describe, expect, it } from "vitest";
import { activeCampaign, addYears, campaignsOverlap, hasPendingCampaign, isActiveAt, runAt, validateSiteConfig } from "../src/index";

/** Yearly repeat (added Dec 7). Runs in UTC+14 (see schedule.test.ts), so local dates never leak in. */

const at = (iso: string) => Date.parse(iso);
const iso = (t: number) => new Date(t).toISOString();
const xmas = { startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", repeat: "yearly" as const };
// Crosses New Year.
const ny = { startsAt: "2026-12-31T18:00:00Z", endsAt: "2027-01-02T06:00:00Z", repeat: "yearly" as const };
const valentine = { startsAt: "2027-02-07T00:00:00Z", endsAt: "2027-02-15T00:00:00Z", repeat: "yearly" as const };

describe("yearly campaigns", () => {
  it("come back on the same UTC dates and times every year, to the millisecond", () => {
    for (const year of [2027, 2028, 2031, 2040]) {
      expect(isActiveAt(xmas, at(`${year}-11-30T23:59:59.999Z`)), `${year} before`).toBe(false);
      expect(isActiveAt(xmas, at(`${year}-12-01T00:00:00Z`)), `${year} start`).toBe(true);
      expect(isActiveAt(xmas, at(`${year}-12-26T23:59:59.999Z`)), `${year} last moment`).toBe(true);
      expect(isActiveAt(xmas, at(`${year}-12-27T00:00:00Z`)), `${year} end`).toBe(false);
    }
  });

  it("never run before their first year", () => {
    expect(isActiveAt(valentine, at("2026-02-10T00:00:00Z"))).toBe(false);
    expect(runAt(valentine, at("2026-02-10T00:00:00Z"))?.map(iso)).toEqual([valentine.startsAt, valentine.endsAt].map((s) => iso(at(s))));
  });

  it("handle a run that crosses New Year", () => {
    expect(isActiveAt(ny, at("2029-12-31T17:59:59Z"))).toBe(false);
    expect(isActiveAt(ny, at("2029-12-31T18:00:00Z"))).toBe(true);
    expect(isActiveAt(ny, at("2030-01-01T12:00:00Z"))).toBe(true);
    expect(isActiveAt(ny, at("2030-01-02T06:00:00Z"))).toBe(false);
    expect(runAt(ny, at("2030-01-01T12:00:00Z"))?.map(iso)).toEqual(["2029-12-31T18:00:00.000Z", "2030-01-02T06:00:00.000Z"]);
  });

  it("give the next run between runs", () => {
    expect(runAt(xmas, at("2028-06-01T00:00:00Z"))?.map(iso)).toEqual(["2028-12-01T00:00:00.000Z", "2028-12-27T00:00:00.000Z"]);
    expect(runAt(xmas, at("2028-12-30T00:00:00Z"))?.map(iso)).toEqual(["2029-12-01T00:00:00.000Z", "2029-12-27T00:00:00.000Z"]);
  });

  it("move 29 February to 28 February in other years", () => {
    expect(iso(addYears(at("2028-02-29T09:30:00Z"), 1))).toBe("2029-02-28T09:30:00.000Z");
    expect(iso(addYears(at("2028-02-29T09:30:00Z"), 4))).toBe("2032-02-29T09:30:00.000Z");
    const leap = { startsAt: "2028-02-29T00:00:00Z", endsAt: "2028-03-01T00:00:00Z", repeat: "yearly" as const };
    expect(isActiveAt(leap, at("2029-02-28T12:00:00Z"))).toBe(true);
    expect(isActiveAt(leap, at("2029-03-01T00:00:00Z"))).toBe(false);
  });

  it("are always pending, while one-off campaigns finish", () => {
    expect(hasPendingCampaign([xmas], at("2035-07-01T00:00:00Z"))).toBe(true);
    expect(hasPendingCampaign([{ startsAt: xmas.startsAt, endsAt: xmas.endsAt }], at("2027-01-01T00:00:00Z"))).toBe(false);
  });

  it("hand over to the next campaign in later years", () => {
    const list = [xmas, { ...ny, startsAt: "2026-12-27T00:00:00Z" }];
    expect(activeCampaign(list, at("2031-12-26T23:59:59Z"))).toBe(list[0]);
    expect(activeCampaign(list, at("2031-12-27T00:00:00Z"))).toBe(list[1]);
  });
});

describe("overlaps in any year", () => {
  const once = (startsAt: string, endsAt: string) => ({ startsAt, endsAt });

  it("finds a one-off campaign that clashes with a later year's run", () => {
    expect(campaignsOverlap(xmas, once("2029-12-20T00:00:00Z", "2029-12-28T00:00:00Z"))).toBe(true);
    expect(campaignsOverlap(once("2029-12-20T00:00:00Z", "2029-12-28T00:00:00Z"), xmas)).toBe(true);
    expect(campaignsOverlap(xmas, once("2029-12-27T00:00:00Z", "2030-01-02T00:00:00Z"))).toBe(false);
    // Before the first run: no clash.
    expect(campaignsOverlap(xmas, once("2025-12-01T00:00:00Z", "2025-12-27T00:00:00Z"))).toBe(false);
  });

  it("finds two yearly campaigns that clash, even when they start years apart", () => {
    const later = { startsAt: "2030-12-20T00:00:00Z", endsAt: "2030-12-31T00:00:00Z", repeat: "yearly" as const };
    expect(campaignsOverlap(xmas, later)).toBe(true);
    expect(campaignsOverlap(xmas, ny)).toBe(false);
    expect(campaignsOverlap(xmas, valentine)).toBe(false);
  });

  it("are rejected in a published config", () => {
    const theme = { accent: "#c62828" };
    const config = (campaigns: object[]) => validateSiteConfig({ v: 1, siteId: "demoSite01", campaigns });
    const ok = config([{ id: "a", ...xmas, theme }, { id: "b", ...valentine, theme }]);
    expect(ok.ok && ok.value.campaigns.map((c) => c.repeat)).toEqual(["yearly", "yearly"]);
    const bad = config([{ id: "a", ...xmas, theme }, { id: "b", startsAt: "2028-12-20T00:00:00Z", endsAt: "2028-12-30T00:00:00Z", theme }]);
    expect(bad.ok ? [] : bad.errors).toEqual(["campaigns: b overlaps a"]);
  });

  it("refuse other repeat words and runs over 183 days", () => {
    const theme = { accent: "#c62828" };
    const errors = (c: object) => {
      const r = validateSiteConfig({ v: 1, siteId: "demoSite01", campaigns: [{ id: "a", theme, ...c }] });
      return r.ok ? [] : r.errors;
    };
    expect(errors({ ...xmas, repeat: "monthly" })).toEqual(["campaigns[0].repeat: must be yearly"]);
    expect(errors({ ...xmas, startsAt: "2026-06-01T00:00:00Z" })).toEqual(["campaigns[0].repeat: a yearly campaign runs at most 183 days"]);
    expect(errors({ ...xmas, startsAt: "2026-06-27T00:00:00Z" })).toEqual([]);
  });
});
