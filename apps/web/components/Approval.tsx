import type { ApprovalDecision, ApprovalState, ApprovalStatus } from "../lib/server/approvals";

/**
 * How a campaign stands with the client (Dec 7), shared by the dashboard, the
 * client pages and the approval page. Names and notes are shown as text.
 */

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

const LABELS: Record<ApprovalState, string> = {
  none: "Not decided yet",
  approved: "Approved",
  changes: "Changes asked for",
  changed: "Changed since the last answer",
};

export function ApprovalBadge({ state }: { state: ApprovalState }) {
  return (
    <span className="a-approval-badge" data-state={state}>
      {LABELS[state]}
    </span>
  );
}

/** One sentence on where things stand, for the given reader. */
export function approvalSummary(status: ApprovalStatus, reader: "agency" | "client"): string {
  const l = status.latest;
  switch (status.state) {
    case "none":
      return reader === "agency" ? "Nobody has approved this campaign yet." : "Nobody has approved this campaign yet. Preview it, then approve it or ask for changes.";
    case "approved":
      return `${l!.name} approved this version on ${when(l!.createdAt)}.`;
    case "changes":
      return `${l!.name} asked for changes on ${when(l!.createdAt)}.`;
    case "changed":
      return reader === "agency"
        ? `You changed the campaign after ${l!.name} last answered (${when(l!.createdAt)}). Ask them to look again.`
        : `The agency changed this campaign after the last answer. Please look again.`;
  }
}

function Entry({ d }: { d: ApprovalDecision }) {
  return (
    <li className="a-decision" data-decision={d.decision}>
      <p className="a-decision-head">
        <strong>{d.name}</strong> {d.decision === "approved" ? "approved" : "asked for changes"}
        <span className="a-muted">
          {" "}
          on {when(d.createdAt)}
          {!d.current && " (an earlier version)"}
        </span>
      </p>
      {d.note && <p className="a-decision-note">{d.note}</p>}
    </li>
  );
}

export function ApprovalHistory({ history }: { history: ApprovalDecision[] }) {
  if (!history.length) return null;
  return (
    <ol className="a-decisions" aria-label="Answers, newest first">
      {history.map((d, i) => (
        <Entry key={i} d={d} />
      ))}
    </ol>
  );
}
