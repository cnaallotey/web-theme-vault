/**
 * Campaign scheduling. All dates are UTC instants; `now` is milliseconds since
 * the epoch from the server's clock (see DeliveredConfig.now), never the
 * visitor's local time zone.
 *
 * A yearly campaign stores its first run. It comes back every year on the same
 * UTC month, day and time, for the same length; 29 February becomes 28
 * February in other years.
 */

export type Repeat = "yearly";

interface Window {
  startsAt: string;
  endsAt: string;
  repeat?: Repeat;
}

/** The longest a yearly campaign may run each year, in days, so one year's run never meets the next. */
export const REPEAT_MAX_DAYS = 183;
const DAY_MS = 86_400_000;

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The same UTC month, day and time `years` later. */
export function addYears(t: number, years: number): number {
  const d = new Date(t);
  const y = d.getUTCFullYear() + years;
  const m = d.getUTCMonth();
  const day = m === 1 && d.getUTCDate() === 29 && !isLeap(y) ? 28 : d.getUTCDate();
  return Date.UTC(y, m, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
}

/** True when a yearly campaign's length is allowed. */
export const repeatLengthOk = (startsAt: number, endsAt: number) => endsAt - startsAt <= REPEAT_MAX_DAYS * DAY_MS;

/**
 * The run in force at `now`, else the next one, as [start, end) in ms.
 * Null once a one-off campaign has ended; a yearly one always has a next run.
 */
export function runAt(c: Window, now: number): [number, number] | null {
  const s = Date.parse(c.startsAt);
  const e = Date.parse(c.endsAt);
  if (now < e) return [s, e];
  if (c.repeat !== "yearly") return null;
  // Start a year early, in case this year's run began last year (across New Year).
  for (let k = Math.max(1, new Date(now).getUTCFullYear() - new Date(s).getUTCFullYear() - 1); ; k++) {
    const end = addYears(e, k);
    if (now < end) return [addYears(s, k), end];
  }
}

/** Live from startsAt (inclusive) until endsAt (exclusive), every year for yearly campaigns. */
export function isActiveAt(campaign: Window, now: number): boolean {
  const run = runAt(campaign, now);
  return run !== null && run[0] <= now;
}

/** The campaign live at `now`, or null. Campaigns never overlap, so there is at most one. */
export function activeCampaign<T extends Window>(campaigns: readonly T[], now: number): T | null {
  return campaigns.find((c) => isActiveAt(c, now)) ?? null;
}

/** True while any campaign is live or still to come. A yearly campaign always is. */
export function hasPendingCampaign(campaigns: readonly Window[], now: number): boolean {
  return campaigns.some((c) => runAt(c, now) !== null);
}

/** Every run of `c` that starts in or before `lastYear`. Server side only (holidays.ts); the embed never needs it. */
export function runsUntil(c: Window, lastYear: number): [number, number][] {
  const s = Date.parse(c.startsAt);
  const e = Date.parse(c.endsAt);
  if (c.repeat !== "yearly") return [[s, e]];
  const out: [number, number][] = [];
  for (let k = 0; new Date(s).getUTCFullYear() + k <= lastYear; k++) out.push([addYears(s, k), addYears(e, k)]);
  return out;
}

/** True if any run of `a` overlaps any run of `b`. */
export function campaignsOverlap(a: Window, b: Window): boolean {
  const year = (iso: string) => new Date(Date.parse(iso)).getUTCFullYear();
  // Far enough ahead to pass every one-off date and a full leap-year cycle of both.
  const lastYear = Math.max(year(a.endsAt), year(b.endsAt)) + 5;
  const runsB = runsUntil(b, lastYear);
  return runsUntil(a, lastYear).some(([s1, e1]) => runsB.some(([s2, e2]) => s1 < e2 && s2 < e1));
}
