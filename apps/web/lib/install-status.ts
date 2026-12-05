/**
 * Install status from sites.last_seen_at, which the Delivery Worker sets when
 * the script pings. Pings come at most once a day per visitor's browser and
 * last_seen_at moves at most every 10 minutes, so "last seen" is approximate.
 */
export const STALE_AFTER_DAYS = 7;

export type InstallStatus =
  | { kind: "never" }
  | { kind: "seen"; ago: string }
  | { kind: "stale"; days: number };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

export function timeAgo(ms: number): string {
  if (ms < 2 * MINUTE) return "just now";
  if (ms < HOUR) return plural(Math.floor(ms / MINUTE), "minute");
  if (ms < DAY) return plural(Math.floor(ms / HOUR), "hour");
  return plural(Math.floor(ms / DAY), "day");
}

export function installStatus(lastSeenAt: string | null, now = Date.now()): InstallStatus {
  const seen = lastSeenAt ? Date.parse(lastSeenAt) : NaN;
  if (!Number.isFinite(seen)) return { kind: "never" };
  const ms = Math.max(0, now - seen);
  if (ms >= STALE_AFTER_DAYS * DAY) return { kind: "stale", days: Math.floor(ms / DAY) };
  return { kind: "seen", ago: timeAgo(ms) };
}
