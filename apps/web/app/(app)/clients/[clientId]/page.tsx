import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../../components/forms";
import { OnlyFor } from "../../../../components/Role";
import { Card, Empty, Field, PageHead, inputClass } from "../../../../components/ui";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { accountPlan, can, CLIENT_LIMITS, getClient, listMembers, listSites } from "../../../../lib/server";
import { deleteClientAction, inviteMemberAction, removeMemberAction, renameClientAction, setSiteClientAction } from "../../actions";

export default async function ClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const session = await requireAccount();
  const { clientId } = await params;
  const client = await orNotFound(getClient(env, session.accountId, clientId));
  const [members, sites, plan] = await Promise.all([listMembers(env, session.accountId, client.id), listSites(env, session.accountId), accountPlan(env, session.accountId)]);
  const theirs = sites.filter((s) => s.clientId === client.id);
  const others = sites.filter((s) => s.clientId !== client.id);
  const hidden = { clientId: client.id };
  const manage = can(session.role, "publish");

  return (
    <>
      <PageHead back={{ href: "/clients", label: "Clients" }} title={client.name} />

      <Card title="Sites">
        {theirs.length === 0 ? (
          <Empty>No sites yet. Add one of your sites below.</Empty>
        ) : (
          <ul className="a-client-sites">
            {theirs.map((s) => (
              <li key={s.id}>
                <Link className="a-row-link" href={`/sites/${s.id}`}>
                  {s.domain}
                </Link>
                {manage && (
                  <ActionForm action={setSiteClientAction} hidden={{ siteId: s.id, clientId: "", back: client.id }} submit="Take out" variant="secondary" className="a-row-form" />
                )}
              </li>
            ))}
          </ul>
        )}
        {manage && others.length > 0 && (
          <ActionForm action={setSiteClientAction} hidden={{ back: client.id, clientId: client.id }} submit="Add site" className="a-inline-form">
            <Field label="Add one of your sites" hint="A site belongs to one client at most. Adding it here takes it from any other client.">
              <select name="siteId" className={inputClass}>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.domain}
                  </option>
                ))}
              </select>
            </Field>
          </ActionForm>
        )}
      </Card>

      <Card title="People">
        <p className="a-card-help">
          People you invite sign in with their email on the client pages. They see this client&apos;s sites and campaigns, open previews and click reports, and approve
          campaigns or ask for changes. Nothing else.
        </p>
        {members.length === 0 ? (
          <Empty>Nobody invited yet.</Empty>
        ) : (
          <ul className="a-client-sites">
            {members.map((m) => (
              <li key={m.id}>
                <span>{m.email}</span>
                {manage && <ActionForm action={removeMemberAction} hidden={{ ...hidden, memberId: m.id }} submit="Remove" variant="secondary" className="a-row-form" />}
              </li>
            ))}
          </ul>
        )}
        <OnlyFor role={session.role} need="publish" what="invite or remove a client's people">
        <ActionForm action={inviteMemberAction} hidden={hidden} submit="Send invitation" className="a-inline-form">
          <Field label="Email" hint={`Up to ${plan.info.peoplePerClient} people. Inviting someone again sends a fresh link.`}>
            <input name="email" type="email" required autoComplete="off" className={inputClass} placeholder="owner@client.com" />
          </Field>
        </ActionForm>
        </OnlyFor>
      </Card>

      <Card title="Client details">
        <OnlyFor role={session.role} need="publish" what="rename or delete a client">
        <ActionForm action={renameClientAction} hidden={hidden} submit="Rename" variant="secondary" className="a-inline-form">
          <Field label="Name">
            <input name="name" required maxLength={CLIENT_LIMITS.name} defaultValue={client.name} className={inputClass} />
          </Field>
        </ActionForm>
        <div className="a-danger-zone">
          <p>Deleting the client removes everyone invited to it. Its sites and campaigns stay, with no client.</p>
          <ActionForm action={deleteClientAction} hidden={hidden} submit="Delete client" variant="danger" />
        </div>
        </OnlyFor>
      </Card>
    </>
  );
}
