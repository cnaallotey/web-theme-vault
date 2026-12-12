import { env } from "cloudflare:workers";
import Link from "next/link";
import { ApprovalBadge, when } from "../../../../components/Approval";
import { ActionForm } from "../../../../components/forms";
import { OnlyFor } from "../../../../components/Role";
import { DateRange } from "../../../../components/DateRange";
import { Card, Empty, PageHead, StateBadge } from "../../../../components/ui";
import { installStatus } from "../../../../lib/install-status";
import { repeatLabel } from "../../../../lib/repeat-label";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { can, getGroup } from "../../../../lib/server";
import { publishGroupAction, saveGroupDatesAction, switchOffGroupAction } from "../../group-actions";

const fmt = (iso: string | null) => (iso ? new Date(iso).toUTCString().replace(" GMT", " UTC") : "Not set");
const sites = (n: number) => `${n} ${n === 1 ? "site" : "sites"}`;

/** One theme on several sites (Dec 11): each site's campaign, and changes for all of them at once. */
export default async function GroupPage({ params }: { params: Promise<{ groupId: string }> }) {
  const session = await requireAccount();
  const { groupId } = await params;
  const group = await orNotFound(getGroup(env, session.accountId, groupId));
  const list = group.campaigns;
  const toPublish = list.filter((c) => c.state === "draft" || c.state === "off").length;
  const published = list.filter((c) => c.state === "live" || c.state === "scheduled" || c.state === "ended").length;
  const unapproved = list.filter((c) => c.approval !== null && c.approval !== "approved").length;
  const noScript = list.filter((c) => installStatus(c.lastSeenAt).kind !== "seen").length;
  const first = list[0];
  const editorsLocked = published > 0 && !can(session.role, "publish");

  return (
    <>
      <PageHead back={{ href: "/sites", label: "Sites" }} title={group.name}>
        <p className="a-head-note">
          {group.themeName} on {sites(list.length)}. Made by {group.createdBy} on {when(group.createdAt)}.
        </p>
      </PageHead>

      <Card title="Sites in this group">
        {list.length === 0 ? (
          <Empty>This group has no sites left.</Empty>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Site</th>
                  <th>Status</th>
                  <th>Dates</th>
                  <th>Checks</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => {
                  const seen = installStatus(c.lastSeenAt);
                  return (
                    <tr key={c.campaignId}>
                      <td>
                        <Link className="a-row-link" href={`/campaigns/${c.campaignId}`}>
                          {c.domain}
                        </Link>
                        {c.clientName && <span className="block a-muted">for {c.clientName}</span>}
                      </td>
                      <td>
                        <StateBadge state={c.state} />
                      </td>
                      <td className="a-muted">
                        {fmt(c.startsAt)}
                        <span className="block">to {fmt(c.endsAt)}</span>
                        {c.repeat && <span className="block">{repeatLabel(c)}</span>}
                      </td>
                      <td>
                        <span className="a-group-checks">
                          {c.approval && <ApprovalBadge state={c.approval} />}
                          {seen.kind === "never" && <span className="a-seen" data-seen="never">Script not detected</span>}
                          {seen.kind === "stale" && <span className="a-seen" data-seen="stale">Not seen for {seen.days} days</span>}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="a-card-help" style={{ marginTop: "1rem" }}>
          Open a site to change its campaign on its own. The others stay as they are.
        </p>
      </Card>

      {list.length > 0 && (
        <Card title="Publish together">
          <OnlyFor role={session.role} need="publish" what="publish or switch off">
            <div className="a-stack">
              {(unapproved > 0 || noScript > 0) && (
                <ul className="a-group-warn">
                  {unapproved > 0 && (
                    <li>
                      {unapproved === 1 ? "1 client site does" : `${unapproved} client sites do`} not have an approval for the current version. Publishing still works.
                    </li>
                  )}
                  {noScript > 0 && <li>{sites(noScript)} {noScript === 1 ? "has" : "have"} no script seen lately, so visitors there may not see the theme.</li>}
                </ul>
              )}
              <p className="a-muted">
                {toPublish > 0
                  ? `${sites(toPublish)} not published yet. Each one is checked as if you published it on its own: a site whose dates clash with another campaign is skipped and listed.`
                  : "Every campaign in this group is published."}
              </p>
              <div className="a-group-buttons">
                {/* Both stay on the page, so each one's result stays in view after it runs. */}
                <ActionForm
                  action={publishGroupAction}
                  hidden={{ groupId: group.id }}
                  submit={toPublish > 0 ? `Publish on ${sites(toPublish)}` : "Publish all"}
                  className="a-row-form"
                />
                <ActionForm action={switchOffGroupAction} hidden={{ groupId: group.id }} submit="Switch all off" variant="danger" className="a-row-form" />
              </div>
            </div>
          </OnlyFor>
        </Card>
      )}

      {list.length > 0 && (
        <Card title="Same dates for every site">
          <ActionForm action={saveGroupDatesAction} hidden={{ groupId: group.id }} submit="Save dates for all" variant="secondary" keepValues>
            <p className="a-card-help">
              Every site in the group gets these dates. Published ones change on the site straight away.
              {editorsLocked && " As an editor you can change the drafts; published campaigns need an owner or publisher."}
            </p>
            <DateRange startsAt={first?.startsAt ?? null} endsAt={first?.endsAt ?? null} repeat={first?.repeat ?? null} holiday={first?.holiday ?? null} />
          </ActionForm>
        </Card>
      )}
    </>
  );
}
