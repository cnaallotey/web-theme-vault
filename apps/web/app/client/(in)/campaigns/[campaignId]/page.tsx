import { env } from "cloudflare:workers";
import { ApprovalBadge, ApprovalHistory, approvalSummary } from "../../../../../components/Approval";
import { DecisionForm } from "../../../../../components/ApprovalForms";
import { CampaignFacts } from "../../../../../components/CampaignFacts";
import { CampaignReport } from "../../../../../components/CampaignReport";
import { PreviewPanel } from "../../../../../components/forms";
import { Card, PageHead } from "../../../../../components/ui";
import { orNotFound } from "../../../../../lib/next/load";
import { requireClient } from "../../../../../lib/next/session";
import { getClientCampaign } from "../../../../../lib/server";
import { clientDecideAction, clientPreviewAction } from "../../../actions";

export default async function ClientCampaignPage({ params }: { params: Promise<{ campaignId: string }> }) {
  const session = await requireClient();
  const { campaignId } = await params;
  const c = await orNotFound(getClientCampaign(env, session.email, campaignId));
  const hidden = { campaignId: c.id };
  return (
    <>
      <PageHead back={{ href: "/client", label: "Your sites" }} title={`${c.themeName} campaign`}>
        <p className="a-head-note">Prepared by {c.agencyName}{c.clientName ? ` for ${c.clientName}` : ""}.</p>
      </PageHead>

      <Card title="About this campaign">
        <CampaignFacts c={c} />
      </Card>

      <Card title="Preview">
        <PreviewPanel action={clientPreviewAction} hidden={hidden} note={
            c.state === "draft"
              ? `Shows the campaign on ${c.domain} for you only. Visitors see nothing until ${c.agencyName} publishes it.`
              : `Shows the latest saved version on ${c.domain} for you only.`
          } />
      </Card>

      <Card title="Approval" aside={<ApprovalBadge state={c.status.state} />}>
        <div className="a-stack">
          <p>{approvalSummary(c.status, "client")}</p>
          <DecisionForm action={clientDecideAction} hidden={hidden} version={c.status.version} />
          <ApprovalHistory history={c.status.history} />
        </div>
      </Card>

      {(c.state !== "draft" || c.report.days.length > 0) && (
        <Card title="Results">
          <CampaignReport report={c.report} download={`/client/campaigns/${encodeURIComponent(c.id)}/report`} />
        </Card>
      )}
    </>
  );
}
