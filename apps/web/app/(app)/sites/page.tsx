import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Card, Empty, Field, PageHead, inputClass } from "../../../components/ui";
import { installStatus } from "../../../lib/install-status";
import { requireAccount } from "../../../lib/next/session";
import { listSites } from "../../../lib/server";
import { createSiteAction } from "../actions";

export default async function SitesPage() {
  const session = await requireAccount();
  const sites = await listSites(env, session.accountId);
  return (
    <>
      <PageHead title="Sites">
        <p className="a-head-note">
          {sites.length === 0 ? "Nothing stuck on yet" : `${sites.length} ${sites.length === 1 ? "site" : "sites"} on the mat`}
        </p>
      </PageHead>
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
      <Card title="Add a site">
        <ActionForm action={createSiteAction} submit="Add site" className="a-inline-form">
          <Field label="Domain" hint="For example shop.example.com">
            <input name="domain" required className={inputClass} placeholder="shop.example.com" />
          </Field>
        </ActionForm>
      </Card>
    </>
  );
}

function SiteStatus({ lastSeenAt }: { lastSeenAt: string | null }) {
  const status = installStatus(lastSeenAt);
  if (status.kind === "never") return <span className="a-seen" data-seen="never">Not detected yet</span>;
  if (status.kind === "stale") return <span className="a-seen" data-seen="stale">Not seen for {status.days} days</span>;
  return <span className="a-seen" data-seen="ok">Detected, seen {status.ago}</span>;
}
