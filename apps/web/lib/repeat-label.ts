import { HOLIDAYS, type HolidayKey } from "@theme/shared";

/** How a campaign repeats, in words (Dec 12). Empty when it runs once. */
export function repeatLabel(c: { repeat: "yearly" | null; holiday?: HolidayKey | null }, short = false): string {
  if (!c.repeat) return "";
  if (c.holiday) return short ? `Every year with ${HOLIDAYS[c.holiday].name}` : `Repeats every year with ${HOLIDAYS[c.holiday].name}`;
  return short ? "Every year" : "Repeats every year";
}
