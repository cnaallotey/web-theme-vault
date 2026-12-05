import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm, CopyText } from "../../../../components/forms";
import { Card, Field, StateBadge, inputClass } from "../../../../components/ui";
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
      <div>
        <Link href="/sites" className="text-sm text-slate-500 hover:underline">
          ← Sites
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">{site.domain}</h1>
      </div>

      <Card title="Install">
        <div className="space-y-3 text-sm">
          <p>Add this line to every page, just before &lt;/head&gt;. It loads in the background and never blocks the page.</p>
          <CopyText value={snippet} />
          <InstallStatusLine lastSeenAt={site.lastSeenAt} />
        </div>
      </Card>

      <Card title="Campaigns">
        {campaigns.length === 0 ? (
          <p className="mb-4 text-sm text-slate-600">No campaigns yet.</p>
        ) : (
          <table className="mb-4 w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Campaign</th>
                <th>Status</th>
                <th>Starts</th>
                <th>Ends</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td className="py-2">
                    <Link className="font-medium hover:underline" href={`/campaigns/${c.id}`}>
                      {themes.find((t) => t.id === c.themeId)?.name ?? "Campaign"} · {c.id.slice(-6)}
                    </Link>
                  </td>
                  <td>
                    <StateBadge state={c.state} />
                  </td>
                  <td className="text-slate-600">{fmt(c.startsAt)}</td>
                  <td className="text-slate-600">{fmt(c.endsAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ActionForm action={createCampaignAction} hidden={{ siteId: site.id }} submit="Start a campaign" className="flex flex-wrap items-end gap-3">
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
          <p className="text-sm text-slate-600">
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
      <p className="text-slate-600">
        Status: <span className="font-medium text-slate-800">not detected yet.</span> After adding the script, open any page of{" "}
        your site (not a checkout page), then reload this page.
      </p>
    );
  }
  if (status.kind === "stale") {
    return (
      <p className="text-amber-800">
        Status: <span className="font-medium">not seen for {status.days} days</span> (last {fmt(lastSeenAt)}). Check the script
        is still on your site.
      </p>
    );
  }
  return (
    <p className="text-slate-600">
      Status: <span className="font-medium text-emerald-700">script detected</span>, last seen {status.ago}{" "}
      <span className="text-slate-400">({fmt(lastSeenAt)})</span>
    </p>
  );
}
