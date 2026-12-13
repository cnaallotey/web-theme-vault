import { AppError } from "./errors";
import type { Bindings } from "./types";

/**
 * Plans (decided Dec 13, spec "Decided Dec 13: what changes"). Prices are final;
 * the trial's limits and the clients and team numbers were recommended and
 * accepted. `null` means no limit.
 *
 * A trial lasts TRIAL_DAYS from sign-up. When it ends, or a paid plan ends, the
 * account's sites keep working but its themes stop showing (accounts.themes_off_at,
 * see plan-state.ts). While billing is not set up (BILLING_MODE "off"), nobody can
 * pay, so trials do not end.
 */

export type PaidPlan = "shop" | "agency";
export type Plan = "trial" | PaidPlan;
export type Interval = "month" | "year";

export const PAID_PLANS: readonly PaidPlan[] = ["shop", "agency"];
export const INTERVALS: readonly Interval[] = ["month", "year"];
export const TRIAL_DAYS = 14;
export const TRIAL_MS = TRIAL_DAYS * 86_400_000;

export interface PlanInfo {
  label: string;
  prices: Record<Interval, string> | null;
  sites: number | null;
  clients: number;
  peoplePerClient: number;
  /** People in the account, counting the owner and open invitations. */
  team: number;
  whiteLabel: boolean;
  suggestions: boolean;
}

export const PLANS: Record<Plan, PlanInfo> = {
  trial: { label: "Trial", prices: null, sites: 3, clients: 3, peoplePerClient: 20, team: 2, whiteLabel: false, suggestions: false },
  shop: { label: "Shop", prices: { month: "$5 a month", year: "$50 a year" }, sites: 1, clients: 3, peoplePerClient: 20, team: 3, whiteLabel: true, suggestions: true },
  agency: { label: "Agency", prices: { month: "$29 a month", year: "$290 a year" }, sites: 20, clients: 200, peoplePerClient: 20, team: 25, whiteLabel: true, suggestions: true },
};

export const isPaidPlan = (v: unknown): v is PaidPlan => v === "shop" || v === "agency";
export const isInterval = (v: unknown): v is Interval => v === "month" || v === "year";

/** When a trial ends: the stored date, or 14 days after the account was made. */
export const trialEnd = (row: { trial_ends_at: string | null; created_at: string }): string =>
  row.trial_ends_at ?? new Date(new Date(row.created_at).getTime() + TRIAL_MS).toISOString();

export interface AccountPlan {
  plan: Plan;
  info: PlanInfo;
  trialEndsAt: string;
  /** True while the account's themes are not shown on its sites. */
  themesOff: boolean;
}

export async function accountPlan(env: Bindings, accountId: string): Promise<AccountPlan> {
  const row = await env.DB.prepare("SELECT plan, trial_ends_at, created_at, themes_off_at FROM accounts WHERE id = ?")
    .bind(accountId)
    .first<{ plan: Plan; trial_ends_at: string | null; created_at: string; themes_off_at: string | null }>();
  if (!row) throw new AppError("not_found", "Account not found");
  return { plan: row.plan, info: PLANS[row.plan], trialEndsAt: trialEnd(row), themesOff: row.themes_off_at !== null };
}

/** The message when something is past the plan's limit, naming what allows more. */
export function limitMessage(plan: Plan, what: string): string {
  return plan === "agency"
    ? `Your Agency plan includes ${what}.`
    : `Your ${PLANS[plan].label} plan includes ${what}. Choose ${plan === "trial" ? "a plan" : "the Agency plan"} on the Billing page for more.`;
}

/** Refuses a paid-only feature on the trial. */
export function assertPaidFeature(a: AccountPlan, feature: "whiteLabel" | "suggestions", name: string): void {
  if (!a.info[feature]) throw new AppError("forbidden", `${name} comes with the Shop and Agency plans. Choose a plan on the Billing page.`);
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n === 1 ? "1" : n} ${n === 1 ? one : many}`;
