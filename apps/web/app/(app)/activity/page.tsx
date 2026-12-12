import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActivityList } from "../../../components/Activity";
import { Card, PageHead, inputClass } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { ACTIVITY_KEEP_DAYS, listActivity, listActivityActors } from "../../../lib/server";

/** Who did what in this account, newest first (Dec 11). */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ who?: string; before?: string }> }) {
  const session = await requireAccount();
  const q = await searchParams;
  const who = typeof q.who === "string" && q.who ? q.who : undefined;
  const before = typeof q.before === "string" ? q.before : undefined;
  const [page, actors] = await Promise.all([listActivity(env, session.accountId, { actor: who, before }), listActivityActors(env, session.accountId)]);
  const more = page.next ? `/activity?${new URLSearchParams({ ...(who ? { who } : {}), before: page.next })}` : null;

  return (
    <>
      <PageHead title="Activity">
        <p className="a-head-note">Every change your team made, and every answer from your clients, newest first. Kept for {ACTIVITY_KEEP_DAYS} days.</p>
      </PageHead>
      <Card>
        {actors.length > 1 && (
          <form className="a-act-filter" method="get">
            <label className="a-field">
              <span className="a-label">Show</span>
              <select name="who" defaultValue={who ?? ""} className={inputClass}>
                <option value="">Everyone</option>
                {actors.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <button className="a-btn a-btn-secondary">Show</button>
          </form>
        )}
        <ActivityList entries={page.entries} empty={before ? "Nothing older." : "Nothing yet. Changes show up here as your team makes them."} />
        {(more || before) && (
          <p className="a-more">
            {more && <Link href={more}>Older</Link>}
            {before && <Link href={who ? `/activity?${new URLSearchParams({ who })}` : "/activity"}>Newest</Link>}
          </p>
        )}
      </Card>
    </>
  );
}
