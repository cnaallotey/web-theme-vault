import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { OnlyFor } from "../../../components/Role";
import { Card, Empty, Field, PageHead, inputClass } from "../../../components/ui";
import { installStatus } from "../../../lib/install-status";
import { requireAccount } from "../../../lib/next/session";
import { getPlanner, listGroups, listSites, NUDGE_DAYS, type GroupSummary } from "../../../lib/server";
import { createSiteAction } from "../actions";
import { Tip } from "../../../components/Tip";
import { TIPS } from "../../../lib/help/tips";

export default async function SitesPage() {
  const session = await requireAccount();
  const [sites, groups, near] = await Promise.all([
    listSites(env, session.accountId),
    listGroups(env, session.accountId),
    getPlanner(env, session.accountId, new Date(), { days: NUDGE_DAYS }),
  ]);
  const unplanned = near.filter((e) => e.missing > 0);
  return (
    <>
      <PageHead title="Sites">
        <p className="a-head-note">
          {sites.length === 0 ? "Nothing stuck on yet" : `${sites.length} ${sites.length === 1 ? "site" : "sites"} on the mat`}
        </p>
      </PageHead>
      <Tip tip={TIPS.sites} />
      {unplanned.length > 0 && (
        <div className="a-note a-note-warn" role="status">
          {unplanned.map((e) => (
            <p key={`${e.key}${e.day}`}>
              {e.name} is on {new Date(e.day).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long" })} and{" "}
              {e.missing === 1 ? "1 site has" : `${e.missing} sites have`} nothing planned for it.{" "}
              <Link href="/planner" className="a-link">
                Open the planner
              </Link>
            </p>
          ))}
        </div>
      )}
      <Card title="Your sites">
        {sites.length === 0 ? (
          <Empty>No sites yet. Add your first one below, then paste its script tag.</Empty>
        ) : (
          <ul className="a-sites">
            {sites.map((s, i) => (
              <li key={s.id}>
                <Link href={`/sites/${s.id}`} className="a-site">
                  <span className="a-site-mark s-cut" data-tint={i % 4} aria-hidden>
                    {s.domain.replace(/^www\./, "").charAt(0)}
                  </span>
                  <span className="a-site-domain">{s.domain}</span>
                  <SiteStatus lastSeenAt={s.lastSeenAt} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {sites.length > 1 && (
        <Card title="Several sites at once" aside={<Link href="/groups/new" className="a-card-link">Put one theme on several sites</Link>}>
          {groups.length === 0 ? (
            <Empty>Put the same theme on many sites with the same dates, then publish or switch them off together.</Empty>
          ) : (
            <ul className="a-groups">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link href={`/groups/${g.id}`} className="a-group">
                    <span className="a-group-name">{g.name}</span>
                    <small>{groupLine(g)}</small>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <Card title="Add a site">
        <OnlyFor role={session.role} need="publish" what="add sites">
          <ActionForm action={createSiteAction} submit="Add site" className="a-inline-form">
            <Field label="Domain" hint="For example shop.example.com">
              <input name="domain" required className={inputClass} placeholder="shop.example.com" />
            </Field>
          </ActionForm>
        </OnlyFor>
      </Card>
    </>
  );
}

const ORDER = ["live", "scheduled", "draft", "off", "ended"] as const;

/** "Christmas: 3 live, 2 draft". */
function groupLine(g: GroupSummary): string {
  const parts = ORDER.filter((k) => g.counts[k]).map((k) => `${g.counts[k]} ${k}`);
  return `${g.themeName}: ${parts.length ? parts.join(", ") : "no sites left"}`;
}

function SiteStatus({ lastSeenAt }: { lastSeenAt: string | null }) {
  const status = installStatus(lastSeenAt);
  if (status.kind === "never") return <span className="a-seen" data-seen="never">Not detected yet</span>;
  if (status.kind === "stale") return <span className="a-seen" data-seen="stale">Not seen for {status.days} days</span>;
  return <span className="a-seen" data-seen="ok">Detected, seen {status.ago}</span>;
}
