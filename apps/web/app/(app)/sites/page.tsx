import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Card, Field, inputClass } from "../../../components/ui";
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
                <span className="text-xs text-slate-500">{s.lastSeenAt ? "Script detected" : "Not detected yet"}</span>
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
