import { brandedFrom, textOn, type MailBrand } from "./brand-mail";
import { AppError } from "./errors";

/** Who invited a client member, for the invitation email. Names are the agency's own text. */
export interface ClientInvite {
  agency: string;
  client: string;
}

/** An invitation to join an agency's team (Dec 11). Names are the agency's own text. */
export interface TeamInviteMail {
  agency: string;
  /** "owner", "publisher" or "editor". */
  role: string;
  invitedBy: string;
}

/** A finished email: subject, plain text and HTML (Dec 11). */
export interface Mail {
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  sendSignInLink(to: string, url: string, purpose: "signin" | "signup"): Promise<void>;
  /** A sign-in link for the client pages: an invitation when `invite` is given (Dec 7). */
  sendClientLink(to: string, url: string, invite?: ClientInvite, brand?: MailBrand): Promise<void>;
  /** An invitation to join the agency's team (Dec 11). The link opens the join page. */
  sendTeamInvite(to: string, url: string, invite: TeamInviteMail): Promise<void>;
  /** An alert email (Dec 11), written by alert-mail.ts. */
  sendAlert(to: string, mail: Mail): Promise<void>;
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
    console.log(`\n──── Sign-in email (MAIL_MODE=console) ────\nTo: ${to}\nPurpose: ${purpose}\nLink: ${url}\n───────────────────────────────────────────\n`);
  },
  async sendClientLink(to, url, invite, brand) {
    console.log(
      `\n──── Client ${invite ? "invitation" : "sign-in"} email (MAIL_MODE=console) ────\nFrom: ${brandedFrom("themejs <console@localhost>", brand)}\nTo: ${to}\nLink: ${url}\n───────────────────────────────────────────\n`,
    );
  },
  async sendTeamInvite(to, url, invite) {
    console.log(`\n──── Team invitation email (MAIL_MODE=console) ────\nTo: ${to}\nRole: ${invite.role}\nLink: ${url}\n───────────────────────────────────────────\n`);
  },
  async sendAlert(to, mail) {
    console.log(`\n──── Alert email (MAIL_MODE=console) ────\nTo: ${to}\nSubject: ${mail.subject}\n\n${mail.text}\n───────────────────────────────────────────\n`);
  },
};

const notConfigured: Mailer = {
  async sendSignInLink() {
    throw new AppError("unavailable", "Sign-in emails are not set up yet.");
  },
  async sendClientLink() {
    throw new AppError("unavailable", "Emails are not set up yet.");
  },
  async sendTeamInvite() {
    throw new AppError("unavailable", "Emails are not set up yet.");
  },
  async sendAlert() {
    throw new AppError("unavailable", "Emails are not set up yet.");
  },
};

const RESEND_URL = "https://api.resend.com/emails";

export const escapeHtml = (s: string) =>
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

/** The link as a button in the brand's colour, or a plain link without one. */
function button(href: string, label: string, brand?: MailBrand): string {
  if (!brand?.colour) return `<p><a href="${href}">${escapeHtml(label)}</a></p>`;
  const style = `display:inline-block;padding:12px 20px;border-radius:8px;background:${brand.colour};color:${textOn(brand.colour)};font-weight:600;text-decoration:none`;
  return `<p><a href="${href}" style="${style}">${escapeHtml(label)}</a></p>`;
}

/** The agency's logo on top, when it has one email programs can show. */
const logo = (brand?: MailBrand) =>
  brand?.logoUrl ? `<p><img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.name)}" height="40" style="height:40px;width:auto"></p>` : "";

/** Who the email is from at the end: the agency, with the platform named unless the agency hides it. */
function signOff(brand?: MailBrand): { text: string; html: string } {
  if (!brand) return { text: "themejs", html: "" };
  if (brand.hidePlatform) return { text: brand.name, html: `<p>${escapeHtml(brand.name)}</p>` };
  return { text: `${brand.name}\n(sent with themejs)`, html: `<p>${escapeHtml(brand.name)}</p><p style="color:#6b7280;font-size:12px">Sent with themejs on behalf of ${escapeHtml(brand.name)}.</p>` };
}

/**
 * The client pages' sign-in email, or the invitation that starts with one
 * (Dec 7). Valid 7 days when an invitation. With a brand (white label, Dec 12)
 * it speaks as the agency: its name, logo and colour.
 */
export function clientEmail(url: string, invite?: ClientInvite, brand?: MailBrand): Mail {
  const href = escapeHtml(url);
  const end = signOff(brand);
  const where = brand ? (brand.hidePlatform ? `from ${brand.name}` : `from ${brand.name} on themejs`) : "on themejs";
  if (!invite) {
    const text = `Use this link to see your sites ${where}:\n\n${url}\n\nIt works once and expires in 15 minutes. If you did not ask for it, ignore this email.\n\n${end.text}`;
    const html =
      logo(brand) +
      `<p>Use this link to see your sites ${escapeHtml(where)}:</p>${button(href, "Sign in", brand)}` +
      `<p>Or copy this address into your browser:<br>${href}</p>` +
      "<p>It works once and expires in 15 minutes. If you did not ask for it, ignore this email.</p>" +
      end.html;
    return { subject: brand ? `Your sign-in link for ${brand.name}` : "Your themejs sign-in link", text, html };
  }
  const who = `${invite.agency} invited you to see the holiday themes they are preparing for ${invite.client}.`;
  const text =
    `${who}\n\nYou can preview each campaign on your site and approve it or ask for changes. You cannot change anything by accident.\n\n` +
    `${url}\n\nThe link works once and expires in 7 days. Afterwards, sign in with this email address at any time.\n\n${end.text}`;
  const html =
    logo(brand) +
    `<p>${escapeHtml(who)}</p>` +
    "<p>You can preview each campaign on your site and approve it or ask for changes. You cannot change anything by accident.</p>" +
    `${button(href, "See your sites", brand)}<p>Or copy this address into your browser:<br>${href}</p>` +
    "<p>The link works once and expires in 7 days. Afterwards, sign in with this email address at any time.</p>" +
    end.html;
  return { subject: brand ? `${invite.agency} invited you to see your holiday themes` : "You are invited to see your holiday themes", text, html };
}

/** The invitation to join an agency's team (Dec 11). Valid 7 days. */
export function teamInviteEmail(url: string, invite: TeamInviteMail) {
  const href = escapeHtml(url);
  const who = `${invite.invitedBy} invited you to join ${invite.agency} on themejs as ${invite.role === "publisher" ? "a" : "an"} ${invite.role}.`;
  const text =
    `${who}\n\nthemejs puts holiday themes on websites: banners, falling snow, ornaments and more, on a schedule.\n\n` +
    `Open this link to join:\n\n${url}\n\nIt expires in 7 days. If you were not expecting it, ignore this email.\n\nthemejs`;
  const html =
    `<p>${escapeHtml(who)}</p>` +
    "<p>themejs puts holiday themes on websites: banners, falling snow, ornaments and more, on a schedule.</p>" +
    `<p><a href="${href}">Join ${escapeHtml(invite.agency)}</a></p><p>Or copy this address into your browser:<br>${href}</p>` +
    "<p>It expires in 7 days. If you were not expecting it, ignore this email.</p>";
  return { subject: `Join ${invite.agency} on themejs`, text, html };
}

/** Sends through Resend's HTTP API (no SDK, so nothing extra in the Worker). */
export function resendMailer(apiKey: string, from: string, fetchImpl: typeof fetch = fetch): Mailer {
  const send = async (to: string, { subject, text, html }: Mail, brand?: MailBrand) => {
    let res: Response;
    try {
      res = await fetchImpl(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: brandedFrom(from, brand), to: [to], subject, text, html }),
      });
    } catch {
      throw new AppError("unavailable", "The sign-in email could not be sent. Try again in a minute.");
    }
    if (!res.ok) {
      // Status only: the response may echo the address, which does not belong in logs.
      console.error(`Resend rejected an email: HTTP ${res.status}`);
      throw new AppError("unavailable", "The sign-in email could not be sent. Try again in a minute.");
    }
  };
  return {
    sendSignInLink: (to, url, purpose) => send(to, signInEmail(url, purpose)),
    sendClientLink: (to, url, invite, brand) => send(to, clientEmail(url, invite, brand), brand),
    sendTeamInvite: (to, url, invite) => send(to, teamInviteEmail(url, invite)),
    sendAlert: (to, mail) => send(to, mail),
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
