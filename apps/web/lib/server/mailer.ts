import { AppError } from "./errors";

export interface Mailer {
  sendSignInLink(to: string, url: string, purpose: "signin" | "signup"): Promise<void>;
}

export interface MailVars {
  /** "console" (local only) or "resend". Anything else refuses to send. */
  MAIL_MODE?: string;
  /** Sender, e.g. `themejs <signin@themejs.clientra.tech>`. Must be on a domain verified in Resend. */
  MAIL_FROM?: string;
  /** Secret, set with `wrangler secret put RESEND_API_KEY`. Never in wrangler.jsonc. */
  RESEND_API_KEY?: string;
  APP_ORIGIN?: string;
}

/** Local development: prints the link in the terminal running the dashboard. */
export const consoleMailer: Mailer = {
  async sendSignInLink(to, url, purpose) {
    console.log(
      `\n──── Sign-in email (MAIL_MODE=console) ────\nTo: ${to}\nPurpose: ${purpose}\nLink: ${url}\n───────────────────────────────────────────\n`,
    );
  },
};

const notConfigured: Mailer = {
  async sendSignInLink() {
    throw new AppError("unavailable", "Sign-in emails are not set up yet.");
  },
};

const RESEND_URL = "https://api.resend.com/emails";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function signInEmail(url: string, purpose: "signin" | "signup") {
  const subject = purpose === "signup" ? "Finish creating your themejs account" : "Your themejs sign-in link";
  const action = purpose === "signup" ? "finish creating your account" : "sign in";
  const text =
    `Use this link to ${action}:\n\n${url}\n\n` +
    "It works once and expires in 15 minutes. If you did not ask for it, ignore this email.\n\nthemejs";
  const href = escapeHtml(url);
  const html =
    `<p>Use this link to ${action}:</p>` +
    `<p><a href="${href}">${purpose === "signup" ? "Create my account" : "Sign in to themejs"}</a></p>` +
    `<p>Or copy this address into your browser:<br>${href}</p>` +
    "<p>It works once and expires in 15 minutes. If you did not ask for it, ignore this email.</p>";
  return { subject, text, html };
}

/** Sends through Resend's HTTP API (no SDK, so nothing extra in the Worker). */
export function resendMailer(apiKey: string, from: string, fetchImpl: typeof fetch = fetch): Mailer {
  return {
    async sendSignInLink(to, url, purpose) {
      const { subject, text, html } = signInEmail(url, purpose);
      let res: Response;
      try {
        res = await fetchImpl(RESEND_URL, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from, to: [to], subject, text, html }),
        });
      } catch {
        throw new AppError("unavailable", "The sign-in email could not be sent. Try again in a minute.");
      }
      if (!res.ok) {
        // Status only: the response may echo the address, which does not belong in logs.
        console.error(`Resend rejected a sign-in email: HTTP ${res.status}`);
        throw new AppError("unavailable", "The sign-in email could not be sent. Try again in a minute.");
      }
    },
  };
}

const isLocalOrigin = (origin: string | undefined) => !!origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

/**
 * Picks the mailer. "console" only works when the dashboard runs on localhost,
 * so a misconfigured deploy can never write live sign-in links to logs.
 */
export function getMailer(vars: MailVars, fetchImpl?: typeof fetch): Mailer {
  if (vars.MAIL_MODE === "console") return isLocalOrigin(vars.APP_ORIGIN) ? consoleMailer : notConfigured;
  if (vars.MAIL_MODE === "resend" && vars.RESEND_API_KEY && vars.MAIL_FROM) {
    return resendMailer(vars.RESEND_API_KEY, vars.MAIL_FROM, fetchImpl);
  }
  return notConfigured;
}
