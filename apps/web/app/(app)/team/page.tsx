import { env } from "cloudflare:workers";
import { when } from "../../../components/Approval";
import { ActionForm } from "../../../components/forms";
import { OnlyFor } from "../../../components/Role";
import { Card, Field, PageHead, inputClass } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import {
  ALERT_KINDS,
  ALERT_LABELS,
  can,
  getAlertPrefs,
  listTeam,
  listTeamInvites,
  ROLE_HELP,
  ROLE_LABELS,
  ROLES,
  accountPlan,
  type Role,
} from "../../../lib/server";
import { cancelTeamInviteAction, inviteTeammateAction, removeTeammateAction, saveAlertPrefsAction, setTeammateRoleAction } from "../actions";
import { Tip } from "../../../components/Tip";
import { TIPS } from "../../../lib/help/tips";

function RoleSelect({ value }: { value?: Role }) {
  return (
    <select name="role" defaultValue={value ?? "editor"} className={inputClass} aria-label="Role">
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]}
        </option>
      ))}
    </select>
  );
}

/** The people who work in this account, and what each may do (Dec 11). */
export default async function TeamPage() {
  const session = await requireAccount();
  const [team, invites, alerts, plan] = await Promise.all([
    listTeam(env, session.accountId),
    listTeamInvites(env, session.accountId),
    getAlertPrefs(env, session.userId),
    accountPlan(env, session.accountId),
  ]);
  const manage = can(session.role, "team");

  return (
    <>
      <PageHead title="Team">
        <p className="a-head-note">
          Everyone here signs in with their own email and works in {session.accountName}. You are {session.role === "publisher" ? "a" : "an"}{" "}
          {ROLE_LABELS[session.role].toLowerCase()}.
        </p>
      </PageHead>
      <Tip tip={TIPS.team} />

      <Card title="People" aside={<p className="a-files-usage">{team.length + invites.length} of {plan.info.team}, counting invitations</p>}>
        <ul className="a-client-sites a-team">
          {team.map((m) => (
            <li key={m.id}>
              <span className="a-team-who">
                <span>
                  {m.email}
                  {m.id === session.userId && <span className="a-muted"> (you)</span>}
                </span>
                <small>
                  {ROLE_LABELS[m.role]}, joined {when(m.createdAt)}
                </small>
              </span>
              {manage && (
                <span className="a-team-tools">
                  <ActionForm action={setTeammateRoleAction} hidden={{ userId: m.id }} submit="Change role" variant="secondary" className="a-row-form">
                    {/* Keyed by role, so the menu shows the saved role after a change. */}
                    <RoleSelect key={m.role} value={m.role} />
                  </ActionForm>
                  <ActionForm
                    action={removeTeammateAction}
                    hidden={{ userId: m.id }}
                    submit={m.id === session.userId ? "Leave the team" : "Remove"}
                    variant="danger"
                    className="a-row-form"
                  />
                </span>
              )}
            </li>
          ))}
        </ul>

        {invites.length > 0 && (
          <>
            <h3 className="a-subhead">Invited, not joined yet</h3>
            <ul className="a-client-sites a-team">
              {invites.map((i) => (
                <li key={i.id}>
                  <span className="a-team-who">
                    <span>{i.email}</span>
                    <small>
                      {ROLE_LABELS[i.role]}, invited by {i.invitedBy}. The link works until {when(i.expiresAt)}.
                    </small>
                  </span>
                  {manage && (
                    <ActionForm action={cancelTeamInviteAction} hidden={{ inviteId: i.id }} submit="Cancel invitation" variant="secondary" className="a-row-form" />
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <OnlyFor role={session.role} need="team" what="invite people or change roles">
          <ActionForm action={inviteTeammateAction} submit="Send invitation" className="a-inline-form">
            <Field label="Email" hint="They get a link that works for 7 days. Inviting someone again sends a fresh link.">
              <input name="email" type="email" required autoComplete="off" className={inputClass} placeholder="name@youragency.com" />
            </Field>
            <Field label="Role">
              <RoleSelect />
            </Field>
          </ActionForm>
        </OnlyFor>
      </Card>

      <Card title="Your email alerts" id="emails">
        <p className="a-card-help">Emails about this account's campaigns, sent to {session.email}. Everyone on the team chooses their own.</p>
        {/* Keyed by the saved choices, so the switches show them after saving. */}
        <ActionForm key={JSON.stringify(alerts)} action={saveAlertPrefsAction} submit="Save my alerts" variant="secondary" className="a-alerts">
          {ALERT_KINDS.map((k) => (
            <label key={k} className="a-toggle">
              <input type="checkbox" role="switch" className="a-switch" name={k} defaultChecked={alerts[k]} />
              {ALERT_LABELS[k]}
            </label>
          ))}
        </ActionForm>
      </Card>

      <Card title="What each role can do">
        <dl className="a-roles">
          {ROLES.map((r) => (
            <div key={r}>
              <dt>{ROLE_LABELS[r]}</dt>
              <dd>{ROLE_HELP[r]}</dd>
            </div>
          ))}
        </dl>
        <p className="a-card-help" style={{ marginTop: "1rem" }}>
          Every account keeps at least one owner. Each email address belongs to one themejs account.
        </p>
      </Card>
    </>
  );
}
