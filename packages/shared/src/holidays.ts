import { REPEAT_MAX_DAYS, runAt, runsUntil, type Repeat } from "./schedule";

/**
 * Holidays (Dec 12): the dates behind the holiday planner, and campaigns that
 * come back each year with a holiday that moves (Easter, Eid, Mother's Day).
 *
 * A holiday's date is a calendar day, held as midnight UTC of that day. Rules
 * that can be worked out (Easter, "second Sunday of May") are exact. Eid
 * follows the sighting of the moon, so its dates are a PLACEHOLDER table of
 * expected dates for the owner to confirm (see the open questions in spec.md).
 *
 * Server side only: the embed script never sees a holiday. The App Worker
 * writes each holiday campaign's current or next run into the site's config
 * as plain dates, and refreshes it after each run.
 */

export const HOLIDAY_KEYS = [
  "new-year",
  "valentines",
  "ghana-independence",
  "mothering-sunday",
  "easter",
  "eid-al-fitr",
  "mothers-day",
  "eid-al-adha",
  "fathers-day",
  "ghana-founders-day",
  "halloween",
  "black-friday",
  "ghana-farmers-day",
  "christmas",
] as const;
export type HolidayKey = (typeof HOLIDAY_KEYS)[number];

/**
 * The holidays a new site starts with (Dec 13): the ones most sites mark. Mothering
 * Sunday, both Eids and the Ghana holidays start off; the owner turns them on.
 * Sites made before Dec 13 keep every holiday until changed.
 */
export const DEFAULT_SITE_HOLIDAYS: readonly HolidayKey[] = ["new-year", "valentines", "easter", "mothers-day", "fathers-day", "halloween", "black-friday", "christmas"];

export interface Holiday {
  key: HolidayKey;
  name: string;
  /** The built-in theme made for it. */
  themeId: string;
  /** True when the date changes from year to year. */
  moves: boolean;
  /** How the date is found, in words. */
  rule: string;
  /** Suggested run, in days from the holiday's day: starts at midnight UTC `before` days earlier, ends at midnight UTC `after` days later. */
  window: { before: number; after: number };
}

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);

/** The nth `weekday` (0 Sunday … 6 Saturday) of a month. */
function nthWeekday(y: number, m: number, weekday: number, n: number): number {
  const first = new Date(utc(y, m, 1)).getUTCDay();
  return utc(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

/** Western (Gregorian) Easter Sunday: the anonymous Gregorian algorithm. */
export function easterSunday(y: number): number {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month, day);
}

/**
 * PLACEHOLDER: expected dates of Eid al-Fitr and Eid al-Adha, 2026 to 2035.
 * The real day depends on the moon sighting and can differ by a day from
 * country to country. Confirm them before relying on them.
 */
export const EID_DATES: Record<"eid-al-fitr" | "eid-al-adha", readonly string[]> = {
  "eid-al-fitr": ["2026-03-20", "2027-03-10", "2028-02-27", "2029-02-14", "2030-02-04", "2031-01-24", "2032-01-14", "2033-01-02", "2033-12-23", "2034-12-12", "2035-12-01"],
  "eid-al-adha": ["2026-05-27", "2027-05-16", "2028-05-05", "2029-04-24", "2030-04-13", "2031-04-02", "2032-03-22", "2033-03-11", "2034-03-01", "2035-02-18"],
};
/** The last year the Eid table covers. */
export const EID_LAST_YEAR = 2035;

const fromList = (list: readonly string[], y: number) => list.filter((d) => d.startsWith(`${y}-`)).map((d) => Date.parse(`${d}T00:00:00Z`));

/**
 * A holiday's days in one year. A function rather than a table of functions,
 * so bundlers drop it (and the Eid table) from the embed script, which never
 * calls it.
 */
function daysIn(key: HolidayKey, y: number): number[] {
  switch (key) {
    case "new-year":
      return [utc(y, 1, 1)];
    case "valentines":
      return [utc(y, 2, 14)];
    case "ghana-independence":
      return [utc(y, 3, 6)];
    case "mothering-sunday":
      return [easterSunday(y) - 21 * DAY];
    case "easter":
      return [easterSunday(y)];
    case "eid-al-fitr":
    case "eid-al-adha":
      return fromList(EID_DATES[key], y);
    case "mothers-day":
      return [nthWeekday(y, 5, 0, 2)];
    case "fathers-day":
      return [nthWeekday(y, 6, 0, 3)];
    case "ghana-founders-day":
      return [utc(y, 8, 4)];
    case "halloween":
      return [utc(y, 10, 31)];
    case "black-friday":
      return [nthWeekday(y, 11, 4, 4) + DAY];
    case "ghana-farmers-day":
      return [nthWeekday(y, 12, 5, 1)];
    case "christmas":
      return [utc(y, 12, 25)];
  }
}

export const HOLIDAYS: Record<HolidayKey, Holiday> = {
  "new-year": { key: "new-year", name: "New Year", themeId: "builtin-new-year", moves: false, rule: "1 January", window: { before: 2, after: 1 } },
  valentines: { key: "valentines", name: "Valentine's Day", themeId: "builtin-valentines", moves: false, rule: "14 February", window: { before: 7, after: 1 } },
  "ghana-independence": {
    key: "ghana-independence",
    name: "Ghana Independence Day",
    themeId: "builtin-ghana-independence",
    moves: false,
    rule: "6 March",
    window: { before: 5, after: 1 },
  },
  "mothering-sunday": {
    key: "mothering-sunday",
    name: "Mothering Sunday (UK and Ireland)",
    themeId: "builtin-mothers-day",
    moves: true,
    rule: "Three Sundays before Easter",
    window: { before: 7, after: 1 },
  },
  easter: { key: "easter", name: "Easter", themeId: "builtin-easter", moves: true, rule: "Easter Sunday (Western churches)", window: { before: 3, after: 2 } },
  "eid-al-fitr": {
    key: "eid-al-fitr",
    name: "Eid al-Fitr",
    themeId: "builtin-eid",
    moves: true,
    rule: "Expected date, depends on the moon sighting",
    window: { before: 1, after: 3 },
  },
  "mothers-day": {
    key: "mothers-day",
    name: "Mother's Day (May)",
    themeId: "builtin-mothers-day",
    moves: true,
    rule: "Second Sunday of May (Ghana, US and many others)",
    window: { before: 7, after: 1 },
  },
  "eid-al-adha": {
    key: "eid-al-adha",
    name: "Eid al-Adha",
    themeId: "builtin-eid",
    moves: true,
    rule: "Expected date, depends on the moon sighting",
    window: { before: 1, after: 3 },
  },
  "fathers-day": { key: "fathers-day", name: "Father's Day", themeId: "builtin-fathers-day", moves: true, rule: "Third Sunday of June", window: { before: 7, after: 1 } },
  "ghana-founders-day": {
    key: "ghana-founders-day",
    name: "Ghana Founders' Day",
    themeId: "builtin-ghana-founders-day",
    moves: false,
    rule: "4 August",
    window: { before: 3, after: 1 },
  },
  halloween: { key: "halloween", name: "Halloween", themeId: "builtin-halloween", moves: false, rule: "31 October", window: { before: 7, after: 1 } },
  "black-friday": {
    key: "black-friday",
    name: "Black Friday",
    themeId: "builtin-black-friday",
    moves: true,
    rule: "The day after the fourth Thursday of November",
    window: { before: 4, after: 4 },
  },
  "ghana-farmers-day": {
    key: "ghana-farmers-day",
    name: "Ghana Farmers' Day",
    themeId: "builtin-ghana-farmers-day",
    moves: true,
    rule: "First Friday of December",
    window: { before: 3, after: 1 },
  },
  christmas: { key: "christmas", name: "Christmas", themeId: "builtin-christmas", moves: false, rule: "25 December", window: { before: 24, after: 2 } },
};

export const isHolidayKey = (v: unknown): v is HolidayKey => typeof v === "string" && (HOLIDAY_KEYS as readonly string[]).includes(v);

/** The holiday's days (midnight UTC) from `fromYear` to `toYear`, oldest first. */
export function holidayDates(key: HolidayKey, fromYear: number, toYear: number): number[] {
  const out: number[] = [];
  for (let y = fromYear; y <= toYear; y++) out.push(...daysIn(key, y));
  return out;
}

/** The holiday's next day on or after `from` (midnight UTC of today counts), or null past the table. */
export function nextHoliday(key: HolidayKey, from: number): number | null {
  const today = from - (from % DAY);
  const y = new Date(from).getUTCFullYear();
  return holidayDates(key, y, y + 2).find((d) => d >= today) ?? null;
}

/** The suggested run around one of the holiday's days, as [start, end) in ms. */
export function suggestedRun(key: HolidayKey, day: number): [number, number] {
  const { before, after } = HOLIDAYS[key].window;
  return [day - before * DAY, day + after * DAY];
}

/** How far a holiday's day may be from the first run for the run to follow it. */
export const HOLIDAY_NEAR_DAYS = 31;

/**
 * The holiday day a first run follows: the one nearest to it, if within
 * HOLIDAY_NEAR_DAYS of the run. Each later run moves by as many days as the
 * holiday does, keeping its times and length.
 */
export function holidayAnchor(key: HolidayKey, startsAt: number, endsAt: number): number | null {
  const y = new Date(startsAt).getUTCFullYear();
  let best: number | null = null;
  let bestGap = Infinity;
  for (const d of holidayDates(key, y - 1, y + 1)) {
    const gap = d < startsAt ? startsAt - d : d >= endsAt ? d - endsAt + DAY : 0;
    if (gap < bestGap) [best, bestGap] = [d, gap];
  }
  return bestGap <= HOLIDAY_NEAR_DAYS * DAY ? best : null;
}

/** A campaign's dates and repeat, as stored. `holiday` only goes with repeat "yearly". */
export interface CampaignDates {
  startsAt: string;
  endsAt: string;
  repeat?: Repeat;
  holiday?: HolidayKey;
}

/** Every run of a holiday campaign starting in or before `lastYear`, from the first. */
function holidayRunsUntil(c: CampaignDates & { holiday: HolidayKey }, lastYear: number): [number, number][] {
  const s = Date.parse(c.startsAt);
  const e = Date.parse(c.endsAt);
  const anchor = holidayAnchor(c.holiday, s, e);
  if (anchor === null) return [[s, e]];
  const from = new Date(anchor).getUTCFullYear();
  return holidayDates(c.holiday, from, lastYear)
    .filter((d) => d >= anchor)
    .map((d) => [s + d - anchor, e + d - anchor]);
}

/** Every run up to `lastYear`, for any campaign: once, yearly on the same dates, or with a holiday. */
export function campaignRuns(c: CampaignDates, lastYear: number): [number, number][] {
  if (c.repeat === "yearly" && c.holiday) return holidayRunsUntil({ ...c, holiday: c.holiday }, lastYear);
  return runsUntil(c, lastYear);
}

/**
 * The run in force at `now`, else the next one, as [start, end) in ms, for any
 * campaign. Null once a campaign has no more runs: a one-off that ended, or a
 * holiday campaign past the end of a dates table.
 */
export function runOf(c: CampaignDates, now: number): [number, number] | null {
  if (!(c.repeat === "yearly" && c.holiday)) return runAt(c, now);
  const year = new Date(now).getUTCFullYear();
  return campaignRuns(c, year + 2).find(([, end]) => now < end) ?? null;
}

export const isLiveAt = (c: CampaignDates, now: number) => {
  const run = runOf(c, now);
  return run !== null && run[0] <= now;
};

/** Years ahead that clash checks cover when a holiday campaign is involved. */
export const HOLIDAY_CHECK_YEARS = 10;

/** True if any run of `a` overlaps any run of `b`, for the next HOLIDAY_CHECK_YEARS years at least. */
export function runsOverlap(a: CampaignDates, b: CampaignDates): boolean {
  const year = (iso: string) => new Date(Date.parse(iso)).getUTCFullYear();
  const lastYear = Math.max(year(a.endsAt), year(b.endsAt)) + (a.holiday || b.holiday ? HOLIDAY_CHECK_YEARS : 5);
  const runsB = campaignRuns(b, lastYear);
  return campaignRuns(a, lastYear).some(([s1, e1]) => runsB.some(([s2, e2]) => s1 < e2 && s2 < e1));
}

/** Checks a holiday repeat: a moving holiday near the first run, short enough to never meet the next. */
export function holidayProblem(key: HolidayKey, startsAt: number, endsAt: number): string | null {
  if (!HOLIDAYS[key].moves) return `${HOLIDAYS[key].name} is on the same date every year: repeat on the same dates instead.`;
  if (endsAt - startsAt > REPEAT_MAX_DAYS * DAY) return `A campaign that repeats every year can run for at most ${REPEAT_MAX_DAYS} days`;
  if (holidayAnchor(key, startsAt, endsAt) === null) {
    return `To follow ${HOLIDAYS[key].name}, the dates must be within ${HOLIDAY_NEAR_DAYS} days of it.`;
  }
  return null;
}
