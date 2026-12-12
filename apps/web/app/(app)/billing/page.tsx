import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { OnlyFor } from "../../../components/Role";
import { Card, PageHead } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { billingConfig, getBilling, PAID_PLANS, PLANS } from "../../../lib/server";
import { cancelLocalPlanAction, openPortalAction, startCheckoutAction } from "../billing-actions";

const STATUS: Record<string, string> = {
  active: "Paid up",
  trialing: "In Stripe's free period",
  past_due: "Payment failed: Stripe is trying again",
  canceled: "Cancelled",
  unpaid: "Unpaid",
  incomplete: "Waiting for the first payment",
  incomplete_expired: "First payment never made",
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const sites = (n: number | null) => (n === null ? "No site limit" : n === 1 ? "1 site" : `Up to ${n} sites`);

/** The account's plan and paying for it (Dec 12). Stripe in test mode only; owners only. */
export default async function BillingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireAccount();
  const [billing, params] = await Promise.all([getBilling(env, session.accountId), searchParams]);
  const config = billingConfig(env);
  const sub = billing.subscription;
  const inForce = sub && ["active", "trialing", "past_due"].includes(sub.status);
  return (
    <>
      <PageHead title="Billing">
        <p className="a-head-note">Your plan sets how many sites you can add. Sites you already have keep working whatever the plan.</p>
      </PageHead>

      {config.mode === "stripe" && (
        <p className="a-billing-mode">
          <strong>Test mode.</strong> No real payments are taken. Pay with Stripe&apos;s test card 4242 4242 4242 4242, any future date and any CVC.
        </p>
      )}
      {config.mode === "local" && (
        <p className="a-billing-mode">
          <strong>Local test billing.</strong> Choosing a plan applies it at once. Nothing is paid and Stripe is not used.
        </p>
      )}
      {config.mode === "off" && (
        <p className="a-billing-mode">
          <strong>Billing is not set up yet.</strong> Your account keeps working as it is. {config.problem}
        </p>
      )}
      {params.checkout === "done" && (
        <p className="a-billing-done">
          {config.mode === "local" ? "Plan applied." : "Thanks. Your plan is updated as soon as Stripe confirms the payment, usually within seconds. Reload this page if it has not changed."}
        </p>
      )}
      {params.checkout === "ended" && <p className="a-billing-done">Plan cancelled. Your account is back on the trial, and your sites keep working.</p>}
      {params.checkout === "cancelled" && <p className="a-billing-mode">Checkout was cancelled. Nothing was charged.</p>}

      <Card title="Your plan">
        <dl className="a-billing-facts">
          <div>
            <dt>Plan</dt>
            <dd>
              {PLANS[billing.plan].label}
              {PLANS[billing.plan].price && <span className="a-muted"> · {PLANS[billing.plan].price}</span>}
            </dd>
          </div>
          <div>
            <dt>Sites</dt>
            <dd>
              {billing.sites} {billing.siteLimit !== null ? `of ${billing.siteLimit}` : "(no limit on the trial)"}
              {billing.siteLimit !== null && billing.sites > billing.siteLimit && <span className="a-muted"> · all keep working, but no more can be added</span>}
            </dd>
          </div>
          {sub && (
            <div>
              <dt>Payment</dt>
              <dd>{STATUS[sub.status] ?? sub.status}</dd>
            </div>
          )}
          {sub?.currentPeriodEnd && inForce && (
            <div>
              <dt>{sub.cancelAtPeriodEnd ? "Ends on" : "Renews on"}</dt>
              <dd>{day(sub.currentPeriodEnd)}</dd>
            </div>
          )}
        </dl>
        {inForce && sub.provider === "stripe" && (
          <OnlyFor role={session.role} need="billing" what="manage billing">
            <ActionForm action={openPortalAction} submit="Manage billing" variant="secondary" className="a-inline-form" />
            <p className="a-card-help">Change plan, update the card, see invoices or cancel, on Stripe&apos;s page.</p>
          </OnlyFor>
        )}
        {inForce && sub.provider === "local" && (
          <OnlyFor role={session.role} need="billing" what="cancel the plan">
            <ActionForm action={cancelLocalPlanAction} submit="Cancel the test plan" variant="danger" className="a-inline-form" />
          </OnlyFor>
        )}
      </Card>

      {!(inForce && sub.provider === "stripe") && (
        <Card title="Plans">
          <ul className="a-plans">
            {PAID_PLANS.map((p) => {
              const current = inForce && sub.plan === p;
              return (
                <li key={p} className="a-plan" aria-current={current ? "true" : undefined}>
                  <h3>{PLANS[p].label}</h3>
                  <p className="a-plan-price">{PLANS[p].price}</p>
                  <p>{sites(PLANS[p].sites)}</p>
                  {current ? (
                    <p className="a-muted">Your plan</p>
                  ) : (
                    <OnlyFor role={session.role} need="billing" what="choose a plan">
                      <ActionForm action={startCheckoutAction} hidden={{ plan: p }} submit={`Choose ${PLANS[p].label}`} className="a-inline-form" />
                    </OnlyFor>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="a-card-help">
            Prices are in US dollars, billed monthly. <Link href="/help/billing">About plans and billing</Link>
          </p>
        </Card>
      )}
    </>
  );
}
