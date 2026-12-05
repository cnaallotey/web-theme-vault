/**
 * Campaign scheduling. All dates are UTC instants; `now` is milliseconds since
 * the epoch from the server's clock (see DeliveredConfig.now), never the
 * visitor's local time zone.
 */

interface Window {
  startsAt: string;
  endsAt: string;
}

/** Live from startsAt (inclusive) until endsAt (exclusive). */
export function isActiveAt(campaign: Window, now: number): boolean {
  return Date.parse(campaign.startsAt) <= now && now < Date.parse(campaign.endsAt);
}

/** The campaign live at `now`, or null. Campaigns never overlap, so there is at most one. */
export function activeCampaign<T extends Window>(campaigns: readonly T[], now: number): T | null {
  return campaigns.find((c) => isActiveAt(c, now)) ?? null;
}

/** True while any campaign is live or still to come. */
export function hasPendingCampaign(campaigns: readonly Window[], now: number): boolean {
  return campaigns.some((c) => now < Date.parse(c.endsAt));
}
