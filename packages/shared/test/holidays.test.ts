import { describe, expect, it } from "vitest";
import {
  campaignRuns,
  easterSunday,
  EID_DATES,
  HOLIDAY_KEYS,
  HOLIDAYS,
  holidayAnchor,
  holidayDates,
  holidayProblem,
  isLiveAt,
  nextHoliday,
  runOf,
  runsOverlap,
  suggestedRun,
} from "../src/index";

/** Holidays and campaigns that follow a moving holiday (added Dec 12). Runs in UTC+14 (see schedule.test.ts). */

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString();
const DAY = 86_400_000;

describe("holiday dates", () => {
  it("work out Western Easter", () => {
    const known = { 2024: "2024-03-31", 2025: "2025-04-20", 2026: "2026-04-05", 2027: "2027-03-28", 2028: "2028-04-16", 2038: "2038-04-25" };
    for (const [year, date] of Object.entries(known)) expect(iso(easterSunday(Number(year))), year).toBe(iso(day(date)));
  });

  it("work out the holidays tied to a weekday or to Easter", () => {
    expect(holidayDates("mothers-day", 2026, 2027).map(iso)).toEqual([day("2026-05-10"), day("2027-05-09")].map(iso));
    expect(holidayDates("fathers-day", 2026, 2027).map(iso)).toEqual([day("2026-06-21"), day("2027-06-20")].map(iso));
    expect(holidayDates("black-friday", 2026, 2027).map(iso)).toEqual([day("2026-11-27"), day("2027-11-26")].map(iso));
    expect(holidayDates("ghana-farmers-day", 2026, 2027).map(iso)).toEqual([day("2026-12-04"), day("2027-12-03")].map(iso));
    expect(holidayDates("mothering-sunday", 2027, 2027).map(iso)).toEqual([iso(day("2027-03-07"))]);
    expect(holidayDates("christmas", 2026, 2026).map(iso)).toEqual([iso(day("2026-12-25"))]);
  });

  it("take Eid from the table, which can have two in one year and ends", () => {
    expect(holidayDates("eid-al-fitr", 2033, 2033).map(iso)).toEqual([day("2033-01-02"), day("2033-12-23")].map(iso));
    expect(holidayDates("eid-al-adha", 2036, 2040)).toEqual([]);
    for (const list of Object.values(EID_DATES)) expect([...list].sort()).toEqual(list);
  });

  it("every holiday has a built-in theme, a rule and a suggested run around its day", () => {
    for (const key of HOLIDAY_KEYS) {
      const h = HOLIDAYS[key];
      expect(h.themeId).toMatch(/^builtin-/);
      expect(h.rule.length).toBeGreaterThan(0);
      const d = holidayDates(key, 2027, 2027)[0]!;
      const [s, e] = suggestedRun(key, d);
      expect(s <= d && d + DAY <= e, key).toBe(true);
    }
    expect(suggestedRun("christmas", day("2026-12-25")).map(iso)).toEqual([day("2026-12-01"), day("2026-12-27")].map(iso));
  });

  it("find the next day, today included", () => {
    expect(iso(nextHoliday("christmas", Date.parse("2026-12-25T15:00:00Z"))!)).toBe(iso(day("2026-12-25")));
    expect(iso(nextHoliday("christmas", Date.parse("2026-12-26T00:00:00Z"))!)).toBe(iso(day("2027-12-25")));
  });
});

describe("campaigns that follow a moving holiday", () => {
  // Easter 2027 is 28 March: from Thursday 18:00 to Tuesday 06:00.
  const easter = { startsAt: "2027-03-25T18:00:00.000Z", endsAt: "2027-03-30T06:00:00.000Z", repeat: "yearly" as const, holiday: "easter" as const };

  it("move by as many days as the holiday, keeping the time of day and length", () => {
    const runs = campaignRuns(easter, 2029).map(([s, e]) => [iso(s), iso(e)]);
    expect(runs).toEqual([
      ["2027-03-25T18:00:00.000Z", "2027-03-30T06:00:00.000Z"],
      ["2028-04-13T18:00:00.000Z", "2028-04-18T06:00:00.000Z"], // Easter 16 April 2028
      ["2029-03-29T18:00:00.000Z", "2029-04-03T06:00:00.000Z"], // Easter 1 April 2029
    ]);
  });

  it("are live only during a run, and wait for the next one between runs", () => {
    expect(isLiveAt(easter, Date.parse("2028-04-15T12:00:00Z"))).toBe(true);
    expect(isLiveAt(easter, Date.parse("2028-03-28T12:00:00Z"))).toBe(false); // last year's dates
    expect(runOf(easter, Date.parse("2027-06-01T00:00:00Z"))!.map(iso)).toEqual(["2028-04-13T18:00:00.000Z", "2028-04-18T06:00:00.000Z"]);
  });

  it("follow Eid until the table ends, then have no run left", () => {
    const eid = { startsAt: "2027-03-09T00:00:00.000Z", endsAt: "2027-03-13T00:00:00.000Z", repeat: "yearly" as const, holiday: "eid-al-fitr" as const };
    expect(iso(runOf(eid, day("2027-04-01"))![0])).toBe(iso(day("2028-02-26")));
    expect(runOf(eid, day("2036-01-01"))).toBeNull();
  });

  it("anchor to the nearest holiday day, and only near one", () => {
    expect(iso(holidayAnchor("easter", Date.parse(easter.startsAt), Date.parse(easter.endsAt))!)).toBe(iso(day("2027-03-28")));
    expect(holidayAnchor("easter", day("2027-07-01"), day("2027-07-05"))).toBeNull();
    expect(holidayProblem("easter", day("2027-07-01"), day("2027-07-05"))).toMatch(/within 31 days/);
    expect(holidayProblem("christmas", day("2026-12-01"), day("2026-12-27"))).toMatch(/same date every year/);
    expect(holidayProblem("easter", day("2027-01-01"), day("2027-08-01"))).toMatch(/at most 183 days/);
    expect(holidayProblem("easter", Date.parse(easter.startsAt), Date.parse(easter.endsAt))).toBeNull();
  });

  it("clash with a yearly campaign only in the years their runs meet", () => {
    // Fixed 1 to 5 April every year: meets Easter's run in 2029 (29 March to 3 April), not in 2027 or 2028.
    const april = { startsAt: "2027-04-01T00:00:00.000Z", endsAt: "2027-04-05T00:00:00.000Z", repeat: "yearly" as const };
    expect(runsOverlap(easter, april)).toBe(true);
    const may = { startsAt: "2027-05-01T00:00:00.000Z", endsAt: "2027-05-05T00:00:00.000Z", repeat: "yearly" as const };
    expect(runsOverlap(easter, may)).toBe(false);
    // Without the holiday, the same dates never meet April.
    expect(runsOverlap({ startsAt: easter.startsAt, endsAt: easter.endsAt, repeat: "yearly" }, april)).toBe(false);
  });
});
