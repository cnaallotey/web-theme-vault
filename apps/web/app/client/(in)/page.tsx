import { env } from "cloudflare:workers";
import Link from "next/link";
import { ApprovalBadge, when } from "../../../components/Approval";
import { Card, Empty, PageHead, StateBadge } from "../../../components/ui";
import { repeatLabel } from "../../../lib/repeat-label";
import { requireClient } from "../../../lib/next/session";
import { listWorkspaces } from "../../../lib/server";

/** Every client the signed-in person was invited to, with its sites and campaigns. */
export default async function ClientHome() {
  const session = await requireClient();
  const workspaces = await listWorkspaces(env, session.email);
  return (
    <>
      <PageHead title="Your sites">
        <p className="a-head-note">Holiday themes your agency is preparing. Open a campaign to preview it on your site and approve it or ask for changes.</p>
      </PageHead>
      {workspaces.length === 0 && (
        <Card>
          <Empty>You are no longer invited to any client. Ask your agency to invite you again.</Empty>
        </Card>
      )}
      {workspaces.map((w) => (
        <Card key={w.clientId} title={w.clientName} aside={<span className="a-muted">from {w.agencyName}</span>}>
          {w.sites.length === 0 ? (
            <Empty>{w.agencyName} has not added any sites here yet.</Empty>
          ) : (
            w.sites.map((s) => (
              <section key={s.id} className="a-client-site">
                <h3 className="a-client-site-name">{s.domain}</h3>
                {s.campaigns.length === 0 ? (
                  <p className="a-muted">No campaigns yet.</p>
                ) : (
                  <div className="a-table-wrap">
                    <table className="a-table">
                      <thead>
                        <tr>
                          <th>Campaign</th>
                          <th>Status</th>
                          <th>Approval</th>
                          <th>Dates</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.campaigns.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <Link className="a-row-link" href={`/client/campaigns/${c.id}`}>
                                {c.themeName}
                              </Link>
                            </td>
                            <td>
                              <StateBadge state={c.state} />
                            </td>
                            <td>
                              <ApprovalBadge state={c.approval} />
                            </td>
                            <td className="a-muted">
                              {c.startsAt && c.endsAt ? `${when(c.startsAt)} to ${when(c.endsAt)}` : "Dates not set yet"}
                              {c.repeat && <span className="block">{repeatLabel(c, true)}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))
          )}
        </Card>
      ))}
    </>
  );
}
