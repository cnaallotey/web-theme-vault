import { env } from "cloudflare:workers";

export default function CheckEmailPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Check your email</h1>
      <p className="text-sm text-slate-700">
        If that address can sign in, a link is on its way. It works once and expires in 15 minutes.
      </p>
      {env.MAIL_MODE === "console" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Local development: no email is sent. The link is printed in the terminal running the dashboard.
        </p>
      )}
    </>
  );
}
