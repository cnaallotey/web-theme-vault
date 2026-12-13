import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { OnlyFor } from "../../../components/Role";
import { Card, PageHead } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { billingConfig, getBilling, IN_FORCE, INTERVALS, PAID_PLANS, PLANS } from "../../../lib/server";
import { cancelLocalPlanAction, openPortalAction, startCheckoutAction } from "../billing-actions";

const STATUS: Record<string, string> = {
  active: "Paid up",
  in_trial: "In Chargebee's free period",
  non_renewing: "Cancelled: runs to the end of the paid period",
  future: "Starts soon",
  paused: "Paused",
  cancelled: "Cancelled",
  canceled: "Cancelled",
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const sites = (n: number | null) => (n === null ? "No site limit" : n === 1 ? "1 site" : `Up to ${n} sites`);
const clients = (n: number) => (n === 1 ? "1 client" : `Up to ${n} clients`);
const team = (n: number) => `${n} people on your team`;

/** The account's plan and paying for it (Dec 13). Chargebee with Paystack, on Chargebee's test site for now; owners only. */
export default async function BillingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireAccount();
  const [billing, params] = await Promise.all([getBilling(env, session.accountId), searchParams]);
  const config = billingConfig(env);
  const sub = billing.subscription;
  const inForce = sub && IN_FORCE.has(sub.status);
  const now = Date.now();
  const trialLeft = Math.ceil((new Date(billing.trialEndsAt).getTime() - now) / 86_400_000);
  return (
    <>
      <PageHead title="Billing">
        <p className="a-head-note">Your plan sets how many sites, clients and people you can add. When a trial or plan ends, your sites keep working but themes stop showing on them.</p>
      </PageHead>

      {billing.themesOff && (
        <p className="a-billing-off" role="status">
          <strong>Themes are not showing on your sites.</strong> {billing.plan === "trial" ? "Your trial has ended." : "Your plan has ended."} Choose a plan below and your themes come back within a few minutes. Nothing in your account was deleted.
        </p>
      )}
      {config.mode === "chargebee" && (
        <p className="a-billing-mode">
          <strong>Test mode.</strong> No real payments are taken. Pay with one of Chargebee&apos;s test cards for the Paystack gateway.
        </p>
      )}
      {config.mode === "local" && (
        <p className="a-billing-mode">
          <strong>Local test billing.</strong> Choosing a plan applies it at once. Nothing is paid and Chargebee is not used.
        </p>
      )}
      {config.mode === "off" && (
        <p className="a-billing-mode">
          <strong>Billing is not set up yet.</strong> Your account keeps working as it is, and the trial does not end. {config.problem}
        </p>
      )}
      {params.checkout === "done" && (
        <p className="a-billing-done">
          {config.mode === "local" ? "Plan applied." : "Thanks. Your plan is updated as soon as Chargebee confirms the payment, usually within seconds. Reload this page if it has not changed."}
        </p>
      )}
      {params.checkout === "ended" && <p className="a-billing-done">Plan cancelled. Your sites keep working, but themes no longer show on them.</p>}
      {params.checkout === "cancelled" && <p className="a-billing-mode">Checkout was cancelled. Nothing was charged.</p>}

      <Card title="Your plan">
        <dl className="a-billing-facts">
          <div>
            <dt>Plan</dt>
            <dd>
              {PLANS[billing.plan].label}
              {sub && inForce && PLANS[sub.plan].prices && <span className="a-muted">, {PLANS[sub.plan].prices![sub.interval]}</span>}
              {billing.plan === "trial" && !billing.themesOff && (
                <span className="a-muted">
                  , {trialLeft > 1 ? `${trialLeft} days left` : trialLeft === 1 ? "ends within a day" : "ended"} ({day(billing.trialEndsAt)})
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt>Sites</dt>
            <dd>
              {billing.sites} {billing.siteLimit !== null ? `of ${billing.siteLimit}` : ""}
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
        {inForce && sub.provider === "chargebee" && (
          <OnlyFor role={session.role} need="billing" what="manage billing">
            <ActionForm action={openPortalAction} submit="Manage billing" variant="secondary" className="a-inline-form" />
            <p className="a-card-help">Change plan, update the card, see invoices or cancel, on Chargebee&apos;s page.</p>
          </OnlyFor>
        )}
        {inForce && sub.provider === "local" && (
          <OnlyFor role={session.role} need="billing" what="cancel the plan">
            <ActionForm action={cancelLocalPlanAction} submit="Cancel the test plan" variant="danger" className="a-inline-form" />
          </OnlyFor>
        )}
      </Card>

      {!(inForce && sub.provider === "chargebee") && (
        <Card title="Plans">
          <ul className="a-plans">
            {PAID_PLANS.map((p) => {
              const current = inForce && sub.plan === p;
              return (
                <li key={p} className="a-plan" aria-current={current ? "true" : undefined}>
                  <h3>{PLANS[p].label}</h3>
                  <p className="a-plan-price">
                    {PLANS[p].prices!.month} or {PLANS[p].prices!.year}
                  </p>
                  <p>
                    {sites(PLANS[p].sites)}, {clients(PLANS[p].clients).toLowerCase()}, {team(PLANS[p].team)}. White label and theme suggestions.
                  </p>
                  {current ? (
                    <p className="a-muted">Your plan</p>
                  ) : (
                    <OnlyFor role={session.role} need="billing" what="choose a plan">
                      {INTERVALS.map((i) => (
                        <ActionForm
                          key={i}
                          action={startCheckoutAction}
                          hidden={{ plan: p, interval: i }}
                          submit={`${PLANS[p].label}, ${i === "year" ? "yearly" : "monthly"}`}
                          variant={i === "year" ? "secondary" : undefined}
                          className="a-inline-form"
                        />
                      ))}
                    </OnlyFor>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="a-card-help">
            Prices are in US dollars. Yearly costs ten months for twelve. Card payments only. <Link href="/help/billing">About plans and billing</Link>
          </p>
        </Card>
      )}
    </>
  );
}
