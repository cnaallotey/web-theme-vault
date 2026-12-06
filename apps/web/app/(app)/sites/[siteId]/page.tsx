import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm, CopyText } from "../../../../components/forms";
import { Card, Empty, Field, PageHead, StateBadge, inputClass } from "../../../../components/ui";
import { installStatus } from "../../../../lib/install-status";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { getSite, listCampaigns, listThemes } from "../../../../lib/server";
import { createCampaignAction, saveExcludePathsAction } from "../../actions";

const fmt = (iso: string | null) => (iso ? new Date(iso).toUTCString().replace(" GMT", " UTC") : "—");

export default async function SitePage({ params }: { params: Promise<{ siteId: string }> }) {
  const session = await requireAccount();
  const { siteId } = await params;
  const site = await orNotFound(getSite(env, session.accountId, siteId));
  const [campaigns, themes] = await Promise.all([listCampaigns(env, session.accountId, site.id), listThemes(env, session.accountId)]);
  // The domain in DELIVERY_ORIGIN is a placeholder until the product domain is decided.
  const snippet = `<script async src="${env.DELIVERY_ORIGIN}/theme.js" data-site="${site.id}"></script>`;

  return (
    <>
      <PageHead back={{ href: "/sites", label: "Sites" }} title={site.domain} />

      <Card title="Install">
        <div className="a-stack">
          <p>Add this line to every page, just before &lt;/head&gt;. It loads in the background and never blocks the page.</p>
          <CopyText value={snippet} />
          <InstallStatusLine lastSeenAt={site.lastSeenAt} />
        </div>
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
                  <td className="a-muted">{fmt(c.endsAt)}</td>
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

      <Card title="Pages to skip">
        <ActionForm action={saveExcludePathsAction} hidden={{ siteId: site.id }} submit="Save">
          <p className="a-muted">
            Themes never run on checkout, cart, basket, payment or order pages. Add any other paths to skip, one per line.
          </p>
          <textarea name="paths" rows={4} className={inputClass} defaultValue={site.excludePaths.join("\n")} placeholder="/account" />
        </ActionForm>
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
