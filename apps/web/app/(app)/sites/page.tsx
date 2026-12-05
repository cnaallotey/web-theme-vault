import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Card, Field, inputClass } from "../../../components/ui";
import { installStatus } from "../../../lib/install-status";
import { requireAccount } from "../../../lib/next/session";
import { listSites } from "../../../lib/server";
import { createSiteAction } from "../actions";

export default async function SitesPage() {
  const session = await requireAccount();
  const sites = await listSites(env, session.accountId);
  return (
    <>
      <h1 className="text-2xl font-semibold">Sites</h1>
      <Card title="Your sites">
        {sites.length === 0 ? (
          <p className="text-sm text-slate-600">No sites yet. Add one below.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sites.map((s) => (
              <li key={s.id} className="flex items-center justify-between py-3">
                <Link href={`/sites/${s.id}`} className="font-medium text-slate-900 hover:underline">
                  {s.domain}
                </Link>
                <SiteStatus lastSeenAt={s.lastSeenAt} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Add a site">
        <ActionForm action={createSiteAction} submit="Add site">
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
  if (status.kind === "never") return <span className="text-xs text-slate-500">Not detected yet</span>;
  if (status.kind === "stale") return <span className="text-xs text-amber-700">Not seen for {status.days} days</span>;
  return <span className="text-xs text-emerald-700">Detected, seen {status.ago}</span>;
}
