import { env } from "cloudflare:workers";
import Link from "next/link";
import { when } from "../../../components/Approval";
import { ActionForm } from "../../../components/forms";
import { ROLE_HELP, ROLE_LABELS, viewTeamInvite } from "../../../lib/server";
import { joinTeamAction } from "../actions";

/** The page an invitation email opens. Joining needs a press, so link scanners cannot use it up. */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await viewTeamInvite(env, token);
  if (!invite) {
    return (
      <>
        <h1 className="a-auth-title">This invitation no longer works.</h1>
        <p className="a-auth-lede">
          It was used, cancelled or is more than 7 days old. Ask the person who invited you for a new one. Already on the team? <Link href="/signin">Sign in</Link>.
        </p>
      </>
    );
  }
  const role = ROLE_LABELS[invite.role].toLowerCase();
  return (
    <>
      <h1 className="a-auth-title">Join {invite.agency}.</h1>
      <p className="a-auth-lede">
        {invite.invitedBy} invited {invite.email} to join as {invite.role === "publisher" ? "a" : "an"} {role}. {ROLE_HELP[invite.role]}
      </p>
      <ActionForm action={joinTeamAction} hidden={{ token }} submit={`Join ${invite.agency}`} className="a-auth-form" />
      <p className="a-auth-small">The invitation works until {when(invite.expiresAt)}.</p>
    </>
  );
}
