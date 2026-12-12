import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm, CopyText } from "../../../../components/forms";
import { OnlyFor } from "../../../../components/Role";
import { Card, Empty, Field, PageHead, StateBadge, inputClass } from "../../../../components/ui";
import { installSnippet } from "../../../../lib/install-snippet";
import { installStatus } from "../../../../lib/install-status";
import { repeatLabel } from "../../../../lib/repeat-label";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { getSite, listCampaigns, listClients, listThemes } from "../../../../lib/server";
import { createCampaignAction, saveExcludePathsAction, setSiteClientAction } from "../../actions";
import { saveSiteHolidaysAction } from "../../planner-actions";
import { HOLIDAY_KEYS, HOLIDAYS } from "@theme/shared";
import { Tip } from "../../../../components/Tip";
import { TIPS } from "../../../../lib/help/tips";

const fmt = (iso: string | null) => (iso ? new Date(iso).toUTCString().replace(" GMT", " UTC") : "—");

export default async function SitePage({ params }: { params: Promise<{ siteId: string }> }) {
  const session = await requireAccount();
  const { siteId } = await params;
  const site = await orNotFound(getSite(env, session.accountId, siteId));
  const [campaigns, themes, clients] = await Promise.all([listCampaigns(env, session.accountId, site.id), listThemes(env, session.accountId), listClients(env, session.accountId)]);
  // The domain in DELIVERY_ORIGIN is a placeholder until the product domain is decided.
  const snippet = installSnippet(env.DELIVERY_ORIGIN, site.id);

  return (
    <>
      <PageHead back={{ href: "/sites", label: "Sites" }} title={site.domain} />
      <Tip tip={TIPS.site} />

      <Card title="Install">
        <div className="a-stack">
          <p>
            Add this line to every page, just before &lt;/head&gt;. It loads in the background and never blocks the page.{" "}
            <Link href="/help/install">How to add it on Shopify, WordPress, Wix and others</Link>
          </p>
          <CopyText value={snippet} />
          <p className="a-card-help">
            On WordPress or Shopify, the themejs plugin or app adds it for you: paste in this site ID instead.
          </p>
          <CopyText value={site.id} />
          <InstallStatusLine lastSeenAt={site.lastSeenAt} />
        </div>
      </Card>

      <Card title="Client">
        {clients.length === 0 ? (
          <p className="a-card-help">
            Building this site for a client? Add the client on the <Link href="/clients">Clients</Link> page, so their people can see and approve its campaigns.
          </p>
        ) : (
          <OnlyFor role={session.role} need="publish" what="change which client a site belongs to">
          <ActionForm action={setSiteClientAction} hidden={{ siteId: site.id }} submit="Save" variant="secondary" className="a-inline-form">
            <Field label="This site belongs to" hint="The client's invited people can see this site's campaigns and approve them.">
              <select name="clientId" defaultValue={site.clientId ?? ""} className={inputClass}>
                <option value="">No client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </ActionForm>
          </OnlyFor>
        )}
      </Card>

      <Card title="Campaigns">
        {campaigns.length === 0 ? (
          <Empty>No campaigns yet. Pick a theme below to start one.</Empty>
        ) : (
          <div className="a-table-wrap">
          <table className="a-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Status</th>
                <th>Starts</th>
                <th>Ends</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link className="a-row-link" href={`/campaigns/${c.id}`}>
                      {themes.find((t) => t.id === c.themeId)?.name ?? "Campaign"} <span className="a-muted">#{c.id.slice(-6)}</span>
                    </Link>
                  </td>
                  <td>
                    <StateBadge state={c.state} />
                  </td>
                  <td className="a-muted">{fmt(c.startsAt)}</td>
                  <td className="a-muted">
                    {fmt(c.endsAt)}
                    {c.repeat && <span className="block">{repeatLabel(c)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        <ActionForm action={createCampaignAction} hidden={{ siteId: site.id }} submit="Start a campaign" className="a-inline-form">
          <Field label="Theme">
            <select name="themeId" className={inputClass}>
              {themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.own ? " (yours)" : ""}
                </option>
              ))}
            </select>
          </Field>
        </ActionForm>
      </Card>

      <Card title="Holidays" id="holidays" aside={<Link href={`/planner?site=${site.id}`} className="a-card-link">See them in the planner</Link>}>
        <ActionForm key={JSON.stringify(site.holidays)} action={saveSiteHolidaysAction} hidden={{ siteId: site.id }} submit="Save holidays" variant="secondary">
          <p className="a-card-help">
            The holidays this site marks. The planner shows them, and the team gets a nudge two weeks before one that has nothing planned.
          </p>
          <fieldset className="a-pick-sites">
            <legend className="sr-only">Holidays for {site.domain}</legend>
            {HOLIDAY_KEYS.map((k) => (
              <label key={k}>
                <input type="checkbox" name="holiday" value={k} defaultChecked={site.holidays === null || site.holidays.includes(k)} />
                <span>
                  {HOLIDAYS[k].name}
                  <small>{HOLIDAYS[k].rule}</small>
                </span>
              </label>
            ))}
          </fieldset>
        </ActionForm>
      </Card>

      <Card title="Pages to skip">
        <OnlyFor role={session.role} need="publish" what="change the pages to skip">
        <ActionForm action={saveExcludePathsAction} hidden={{ siteId: site.id }} submit="Save">
          <p className="a-muted">
            Themes never run on checkout, cart, basket, payment or order pages. Add any other paths to skip, one per line.
          </p>
          <textarea name="paths" rows={4} className={inputClass} defaultValue={site.excludePaths.join("\n")} placeholder="/account" />
        </ActionForm>
        </OnlyFor>
      </Card>
    </>
  );
}

function InstallStatusLine({ lastSeenAt }: { lastSeenAt: string | null }) {
  const status = installStatus(lastSeenAt);
  if (status.kind === "never") {
    return (
      <p className="a-status" data-seen="never">
        <span className="a-status-dot" aria-hidden />
        <span>
        Status: <strong>not detected yet.</strong> After adding the script, open any page of{" "}
        your site (not a checkout page), then reload this page.
        </span>
      </p>
    );
  }
  if (status.kind === "stale") {
    return (
      <p className="a-status" data-seen="stale">
        <span className="a-status-dot" aria-hidden />
        <span>
          Status: <strong>not seen for {status.days} days</strong> (last {fmt(lastSeenAt)}). Check the script is still on your site.
        </span>
      </p>
    );
  }
  return (
    <p className="a-status" data-seen="ok">
      <span className="a-status-dot" aria-hidden />
      <span>
        Status: <strong>script detected</strong>, last seen {status.ago} <span className="a-muted">({fmt(lastSeenAt)})</span>
      </span>
    </p>
  );
}
