import { runOf } from "@theme/shared";
import { repeatLabel } from "../lib/repeat-label";
import type { ApprovalView } from "../lib/server/approvals";
import { when } from "./Approval";
import { StateBadge } from "./ui";

/** The plain facts of a campaign, as the client pages and the approval page show them. */
export function CampaignFacts({ c }: { c: ApprovalView }) {
  // A campaign that follows a moving holiday shows its current or next run (Dec 12).
  const run =
    c.repeat && c.holiday && c.startsAt && c.endsAt ? runOf({ startsAt: c.startsAt, endsAt: c.endsAt, repeat: c.repeat, holiday: c.holiday }, Date.now()) : null;
  const [from, to] = run ? [new Date(run[0]).toISOString(), new Date(run[1]).toISOString()] : [c.startsAt, c.endsAt];
  return (
    <dl className="a-facts">
      <div>
        <dt>Site</dt>
        <dd>{c.domain}</dd>
      </div>
      <div>
        <dt>Theme</dt>
        <dd>{c.themeName}</dd>
      </div>
      <div>
        <dt>Runs</dt>
        <dd>
          {from && to ? `${when(from)} to ${when(to)}` : "Dates not set yet"}
          {c.repeat ? `, ${repeatLabel(c, true).replace(/^E/, "e")}` : ""}
        </dd>
      </div>
      <div>
        <dt>Status</dt>
        <dd>
          <StateBadge state={c.state} />
        </dd>
      </div>
    </dl>
  );
}
