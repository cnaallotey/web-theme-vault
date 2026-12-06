import type { CountdownUnit } from "@theme/shared";

const pad = (n: number) => String(n).padStart(2, "0");
const STEP: Record<CountdownUnit, number> = { days: 86400, hours: 3600, minutes: 60, seconds: 1 };

/**
 * The time left as [value, unit letter] pairs, down to `units`. Days appear
 * only while there are any (or when days are all that is shown). Coarser
 * units round up, so "1d" is shown until the very end, never "0d" early.
 * Never negative.
 */
export function remainingParts(ms: number, units: CountdownUnit = "seconds"): [string, string][] {
  const step = STEP[units];
  const total = Math.max(0, units === "seconds" ? Math.floor(ms / 1000) : Math.ceil(ms / 1000 / step) * step);
  const d = Math.floor(total / 86400);
  const parts: [string, string][] = [];
  if (d > 0 || units === "days") parts.push([String(d), "d"]);
  if (step <= 3600) parts.push([pad(Math.floor((total % 86400) / 3600)), "h"]);
  if (step <= 60) parts.push([pad(Math.floor((total % 3600) / 60)), "m"]);
  if (step === 1) parts.push([pad(total % 60), "s"]);
  return parts;
}

/** "12d 04h 05m 09s", or "04h 05m 09s" in the last day. */
export const formatRemaining = (ms: number, units?: CountdownUnit): string =>
  remainingParts(ms, units)
    .map(([v, u]) => v + u)
    .join(" ");
