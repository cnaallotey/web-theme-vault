import { env } from "cloudflare:workers";
import { CampaignReport } from "../../../../components/CampaignReport";
import { ActionForm, PreviewPanel } from "../../../../components/forms";
import { DateRange } from "../../../../components/DateRange";
import { ThemeEditor } from "../../../../components/ThemeEditor";
import { Card, PageHead, StateBadge } from "../../../../components/ui";
import { ActivityList } from "../../../../components/Activity";
import { OnlyFor } from "../../../../components/Role";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { can, listActivity, getApprovalStatus, getCampaign, getCampaignReport, getClient, getPalette, getSite, getTheme, listUploads, suggestInfo } from "../../../../lib/server";
import {
  campaignPreviewAction,
  cancelApprovalLinkAction,
  createApprovalLinkAction,
  publishAction,
  saveCampaignAction,
  switchOffAction,
} from "../../actions";
import { ApprovalBadge, ApprovalHistory, approvalSummary, when } from "../../../../components/Approval";
import { ApprovalLinkMaker } from "../../../../components/ApprovalForms";
import Link from "next/link";
import { HOLIDAYS } from "@theme/shared";
import { Tip } from "../../../../components/Tip";
import { TIPS } from "../../../../lib/help/tips";

const STATE_HELP: Record<string, string> = {
  draft: "Not on the site. Preview it, then publish.",
  scheduled: "Published. It starts on its start date.",
  live: "On the site now.",
  ended: "Its end date has passed, so it has removed itself.",
  off: "Switched off. Publish again to bring it back.",
};

export default async function CampaignPage({ params }: { params: Promise<{ campaignId: string }> }) {
  const session = await requireAccount();
  const { campaignId } = await params;
  const campaign = await orNotFound(getCampaign(env, session.accountId, campaignId));
  const site = await getSite(env, session.accountId, campaign.siteId);
  const theme = await getTheme(env, session.accountId, campaign.themeId).catch(() => null);
  const palette = await getPalette(env, session.accountId);
  const uploads = await listUploads(env, session.accountId);
  const report = await getCampaignReport(env, session.accountId, campaign.id);
  const hidden = { campaignId: campaign.id };
  const approval = await getApprovalStatus(env, session.accountId, campaign.id);
  const client = site.clientId ? await getClient(env, session.accountId, site.clientId).catch(() => null) : null;
  // Publishing stays with the agency; for a client's site it only warns when this version is not approved.
  const history = await listActivity(env, session.accountId, { campaignId: campaign.id, withoutAnswers: true, limit: 10 });
  const lockedForMe = campaign.status === "published" && !can(session.role, "publish");
  const suggest = lockedForMe ? undefined : await suggestInfo(env, session.accountId);
  const again = campaign.holiday ? `It comes back every year with ${HOLIDAYS[campaign.holiday].name}.` : "It comes back on the same dates every year.";
  const unapproved = (client !== null || approval.state !== "none") && approval.state !== "approved";

  return (
    <>
      <PageHead back={{ href: `/sites/${site.id}`, label: site.domain }} title={`${theme?.name ?? "Campaign"} campaign`}>
        <StateBadge state={campaign.state} />
      </PageHead>
      <Tip tip={TIPS.campaign} />
      <p className="a-head-help">
        {campaign.repeat && campaign.status === "published" && campaign.state !== "ended"
          ? campaign.state === "live"
            ? `On the site now. ${again}`
            : `Published. ${again}`
          : STATE_HELP[campaign.state]}
        {campaign.groupId && (
          <>
            {" "}
            It was put on several sites at once: <Link href={`/groups/${campaign.groupId}`}>see the group</Link>.
          </>
        )}
      </p>

      <Card title="Go live">
        <div className="a-golive">
          <OnlyFor role={session.role} need="publish" what={campaign.status === "published" ? "switch a campaign off" : "publish"}>
          {campaign.status !== "published" ? (
            <ActionForm action={publishAction} hidden={hidden} submit="Publish">
              {unapproved && (
                <p className="a-note a-note-warn">
                  {approval.state === "changes"
                    ? "Your client asked for changes to this version. You can still publish."
                    : approval.state === "changed"
                      ? "You changed this campaign after your client last answered. You can still publish."
                      : "Your client has not approved this campaign yet. You can still publish."}
                </p>
              )}
            </ActionForm>
          ) : (
            <ActionForm action={switchOffAction} hidden={hidden} submit="Switch off now" variant="danger" />
          )}
          </OnlyFor>
        </div>
      </Card>

      <Card title="Client approval" aside={<ApprovalBadge state={approval.state} />}>
        <div className="a-stack">
          <p>{approvalSummary(approval, "agency")}</p>
          <p className="a-card-help">
            An approval link lets anyone you send it to preview this campaign on {site.domain} and approve it or ask for changes, without signing in.
            {client ? (
              <>
                {" "}
                People invited to <Link href={`/clients/${client.id}`}>{client.name}</Link> can also answer from their client pages.
              </>
            ) : null}{" "}
            Approving never publishes: you still do that.
          </p>
          {approval.link && (
            <div className="a-approval-link">
              <p>
                A link made on {when(approval.link.createdAt)} works until {when(approval.link.expiresAt)}.
              </p>
              <ActionForm action={cancelApprovalLinkAction} hidden={hidden} submit="Stop the link" variant="secondary" className="a-row-form" />
            </div>
          )}
          <ApprovalLinkMaker action={createApprovalLinkAction} campaignId={campaign.id} hasLink={!!approval.link} />
          <ApprovalHistory history={approval.history} />
        </div>
      </Card>

      {(campaign.status !== "draft" || report.days.length > 0) && (
        <Card title="Results">
          <CampaignReport report={report} download={`/reports/export?campaign=${encodeURIComponent(campaign.id)}`} />
        </Card>
      )}

      <Card title="Dates and design">
        {lockedForMe && (
          <p className="a-role-note">This campaign is published, so saving would change the live site. Only owners and publishers can save it. You can still look and preview.</p>
        )}
        <ActionForm action={saveCampaignAction} hidden={hidden} submit="Save changes" keepValues>
          <DateRange startsAt={campaign.startsAt} endsAt={campaign.endsAt} repeat={campaign.repeat} holiday={campaign.holiday} />
          <ThemeEditor initial={campaign.settings} artBase={env.DELIVERY_ORIGIN} palette={palette} fileName={`${theme?.name ?? "Campaign"} for ${site.domain}`}
            pick={{ campaignId: campaign.id, domain: site.domain }}
            uploads={uploads}
            suggest={suggest}
          />
        </ActionForm>
      </Card>

      <Card title="Preview">
        <PreviewPanel action={campaignPreviewAction} hidden={hidden} />
      </Card>

      <Card title="History" aside={<Link href="/activity">All activity</Link>}>
        <ActivityList entries={history.entries} empty="Nothing yet." />
      </Card>
    </>
  );
}
