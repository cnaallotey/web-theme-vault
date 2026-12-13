import Link from "next/link";
import type { ReactNode } from "react";
import type { ActivityEntry } from "../lib/server/activity";
import { isRole, ROLE_LABELS } from "../lib/server/roles";
import { when } from "./Approval";

/**
 * The activity log, as sentences (Dec 11). Every name and note is text the
 * person typed, so it is rendered as text, never as markup.
 */

const roleName = (r: string | null) => (r && isRole(r) ? ROLE_LABELS[r].toLowerCase() : "a member");
const a = (r: string | null) => (r === "publisher" ? "a" : "an");

function Target({ e }: { e: ActivityEntry }) {
  const label = <strong>{e.target}</strong>;
  if (e.campaignId) return <Link href={`/campaigns/${e.campaignId}`}>{label}</Link>;
  if (e.siteId) return <Link href={`/sites/${e.siteId}`}>{label}</Link>;
  return label;
}

/** What happened, after the person's name. */
export function describe(e: ActivityEntry): ReactNode {
  const t = <Target e={e} />;
  const d = e.detail;
  switch (e.action) {
    case "site.added":
      return <>added the site {t}</>;
    case "site.paths_saved":
      return <>changed the pages to skip on {t}</>;
    case "site.holidays_saved":
      return <>changed the holidays {t} plans for</>;
    case "site.client_set":
      return d ? <>put {t} under the client {d}</> : <>took {t} out of its client</>;
    case "campaign.created":
      return <>started the campaign {t}</>;
    case "campaign.saved":
      return d === "live" ? <>saved changes to {t}, which went to the live site</> : <>saved {t}</>;
    case "campaign.published":
      return d ? <>published {t} with the group “{d}”</> : <>published {t}</>;
    case "campaign.switched_off":
      return d ? <>switched off {t} with the group “{d}”</> : <>switched off {t}</>;
    case "group.created":
      return <>put {t} on {d}</>;
    case "theme.copied":
      return <>made the theme {t}</>;
    case "theme.saved":
      return <>saved the theme {t}</>;
    case "theme.suggested":
      return d ? <>asked for a suggestion for {t} from a scan of {d}</> : <>asked for a suggestion for {t}</>;
    case "suggestions.agreed":
      return <>agreed that scans for theme suggestions send the page outline to Anthropic</>;
    case "palette.saved":
      return <>changed the brand colours</>;
    case "file.uploaded":
      return <>uploaded {t}</>;
    case "file.deleted":
      return <>deleted the file {t}</>;
    case "client.created":
      return <>added the client {t}</>;
    case "client.renamed":
      return <>renamed the client {d} to {t}</>;
    case "client.deleted":
      return <>deleted the client {t}</>;
    case "client.invited":
      return <>invited {t} to see {d}</>;
    case "client.removed":
      return <>took away {t}&apos;s access to {d}</>;
    case "billing.checkout_started":
      return <>chose the {t} plan</>;
    case "billing.plan_cancelled":
      return <>cancelled the {t}</>;
    case "account.branding_saved":
      return <>changed how clients see the agency</>;
    case "approval.link_made":
      return <>made an approval link for {t}</>;
    case "approval.link_stopped":
      return <>stopped the approval link for {t}</>;
    case "approval.approved":
      return <>approved {t}</>;
    case "approval.changes":
      return <>asked for changes to {t}</>;
    case "team.invited":
      return <>invited {t} to the team as {a(d)} {roleName(d)}</>;
    case "team.invite_cancelled":
      return <>cancelled the invitation for {t}</>;
    case "team.joined":
      return <>joined the team as {a(d)} {roleName(d)}</>;
    case "team.role_changed":
      return <>made {t} {a(d)} {roleName(d)}</>;
    case "team.removed":
      return <>removed {t} from the team</>;
    default:
      return <>did something to {t}</>;
  }
}

function Who({ e }: { e: ActivityEntry }) {
  return (
    <span className="a-act-who">
      {e.actor}
      {e.actorKind === "link" && <span className="a-muted"> (approval link)</span>}
      {e.actorKind === "client" && <span className="a-muted"> (client)</span>}
    </span>
  );
}

const NOTED = new Set(["approval.approved", "approval.changes"]);

export function ActivityList({ entries, empty }: { entries: ActivityEntry[]; empty: string }) {
  if (!entries.length) return <p className="a-card-help">{empty}</p>;
  return (
    <ol className="a-acts">
      {entries.map((e) => (
        <li key={e.id} className="a-act" data-kind={e.action.split(".")[0]}>
          <p className="a-act-line">
            <Who e={e} /> {describe(e)}
          </p>
          {NOTED.has(e.action) && e.detail && <p className="a-act-note">{e.detail}</p>}
          <time className="a-act-when" dateTime={e.createdAt}>
            {when(e.createdAt)}
          </time>
        </li>
      ))}
    </ol>
  );
}
