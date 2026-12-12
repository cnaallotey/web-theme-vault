"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { cancelLocalPlan, openBillingPortal, PLANS, startCheckout, type PaidPlan } from "../../lib/server";
import { log, run, text } from "./action-kit";

/**
 * Billing (Dec 12), owners only. Stripe runs in test mode only; local mode
 * applies a plan at once, on localhost, with no payment.
 */

export async function startCheckoutAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let url = "";
  const result = await run<undefined>("billing", async (s) => {
    url = await startCheckout(env, s, text(form, "plan"));
    await log(s, { action: "billing.checkout_started", target: PLANS[text(form, "plan") as PaidPlan].label });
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
