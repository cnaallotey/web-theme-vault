import { env } from "cloudflare:workers";

export default function CheckEmailPage() {
  return (
    <>
      {/* An airmail envelope with its stamp, drawn in CSS. */}
      <div className="a-mail" aria-hidden>
        <span className="a-mail-flap" />
        <span className="a-mail-stamp">15 min</span>
      </div>
      <h1 className="a-auth-title">Check your email.</h1>
      <p className="a-auth-lede">If that address can sign in, a link is on its way. It works once and expires in 15 minutes.</p>
      {env.MAIL_MODE === "console" && (
        <p className="a-note a-note-warn">Local development: no email is sent. The link is printed in the terminal running the dashboard.</p>
      )}
    </>
  );
}
