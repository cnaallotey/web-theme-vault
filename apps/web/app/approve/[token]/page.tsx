import { env } from "cloudflare:workers";
import Link from "next/link";
import { ApprovalBadge, ApprovalHistory, approvalSummary } from "../../../components/Approval";
import { DecisionForm } from "../../../components/ApprovalForms";
import { CampaignFacts } from "../../../components/CampaignFacts";
import { PreviewPanel } from "../../../components/forms";
import { Card, PageHead } from "../../../components/ui";
import { AppError, brandForApprovalLink, viewApprovalLink } from "../../../lib/server";
import { approvalDecideAction, approvalPreviewAction } from "../actions";

/**
 * Where a client lands from an approval link: what the campaign is, a preview
 * on their own site, and Approve or Ask for changes. The token in the address
 * is the only key, and it goes back to the server only in the forms.
 */
export default async function ApprovePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let view;
  try {
    view = await viewApprovalLink(env, token);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    return (
      <>
        <PageHead title="This link no longer works" />
        <Card>
          <p>{err.message}</p>
        </Card>
      </>
    );
  }
  const hidden = { token };
  // The platform's help is left out when the agency hides the platform's name (white label, Dec 12).
  const brand = await brandForApprovalLink(env, token);
  return (
    <>
      <PageHead title={`${view.themeName} for ${view.domain}`}>
        <p className="a-head-note">
          {view.agencyName} asks you to look at this campaign{view.clientName ? ` for ${view.clientName}` : ""}. Preview it on your site, then approve it or ask for
          changes.{" "}
          {view.state === "draft" ? `Nothing changes on your site until ${view.agencyName} publishes it.` : "Your answer does not change what is on your site."}
        </p>
      </PageHead>

      {!brand?.hidePlatform && (
        <p className="a-card-help">
          New to this? <Link href="/help/client-review">How reviewing and approving works</Link>
        </p>
      )}

      <Card title="About this campaign">
        <CampaignFacts c={view} />
      </Card>

      <Card title="Preview">
        <PreviewPanel action={approvalPreviewAction} hidden={hidden} note={`Shows the campaign on ${view.domain} for you only, for the next 24 hours.`} />
      </Card>

      <Card title="Approval" aside={<ApprovalBadge state={view.status.state} />}>
        <div className="a-stack">
          <p>{approvalSummary(view.status, "client")}</p>
          <DecisionForm action={approvalDecideAction} hidden={hidden} version={view.status.version} askName />
          <ApprovalHistory history={view.status.history} />
        </div>
      </Card>
    </>
  );
}
