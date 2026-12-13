"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { cancelLocalPlan, isPaidPlan, openBillingPortal, PLANS, startCheckout } from "../../lib/server";
import { log, run, text } from "./action-kit";

/**
 * Billing (Dec 13), owners only. Chargebee with Paystack, on Chargebee's test
 * site until going live is decided; local mode applies a plan at once, on
 * localhost, with no payment.
 */

export async function startCheckoutAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let url = "";
  const result = await run<undefined>("billing", async (s) => {
    const plan = text(form, "plan");
    const interval = text(form, "interval");
    url = await startCheckout(env, s, plan, interval);
    if (isPaidPlan(plan)) await log(s, { action: "billing.checkout_started", target: `${PLANS[plan].label}, ${interval === "year" ? "yearly" : "monthly"}` });
    return { ok: true };
  });
  if (!result.ok) return result;
  revalidatePath("/billing");
  redirect(url);
}

export async function openPortalAction(_prev: ActionResult): Promise<ActionResult> {
  let url = "";
  const result = await run<undefined>("billing", async (s) => {
    url = await openBillingPortal(env, s.accountId);
    return { ok: true };
  });
  if (!result.ok) return result;
  redirect(url);
}

export async function cancelLocalPlanAction(_prev: ActionResult): Promise<ActionResult> {
  const result = await run<undefined>("billing", async (s) => {
    await cancelLocalPlan(env, s.accountId);
    await log(s, { action: "billing.plan_cancelled", target: "local test plan" });
    return { ok: true };
  });
  if (!result.ok) return result;
  revalidatePath("/billing");
  redirect("/billing?checkout=ended");
}
