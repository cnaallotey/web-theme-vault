import { escapeHtml, type Mail } from "./mailer";

/**
 * The alert emails (Dec 11). Every name in them is someone's own text (the
 * agency, the client, a theme, a person typing on an approval link), so it is
 * escaped in the HTML part and kept on one line in the subject.
 */

/** What every alert says about the campaign it is about. */
export interface AlertCampaign {
  agency: string;
  theme: string;
  domain: string;
  /** Link to the campaign in the dashboard. */
  url: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "Thu, Dec 24, 00:00 UTC". Campaign dates are UTC everywhere. */
export function utcWhen(ms: number): string {
  const d = new Date(ms);
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** "about 23 hours" or "about 45 minutes". */
export function roughly(ms: number): string {
  const hours = Math.round(ms / 3_600_000);
  if (hours >= 1) return `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** Subjects are one line of plain text, so a name can never add a header line. */
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();

function footer(agency: string, settingsUrl: string) {
  const line = `You get this email because alerts are on for you in ${agency} on themejs. Choose which ones you get on your Team page:`;
  return {
    text: `\n\n--\n${line}\n${settingsUrl}`,
    html: `<hr><p style="color:#666;font-size:13px">${escapeHtml(line)} <a href="${escapeHtml(settingsUrl)}">Email alerts</a></p>`,
  };
}

function build(subject: string, paragraphs: string[], button: { label: string; url: string }, agency: string, settingsUrl: string): Mail {
  const end = footer(agency, settingsUrl);
  const text = `${paragraphs.join("\n\n")}\n\n${button.label}: ${button.url}${end.text}\n\nthemejs`;
  const html =
    paragraphs.map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("") +
    `<p><a href="${escapeHtml(button.url)}">${escapeHtml(button.label)}</a></p>${end.html}`;
  return { subject: oneLine(subject), text, html };
}

/** A client approved the campaign or asked for changes. */
export function answerEmail(
  c: AlertCampaign,
  answer: { decision: "approved" | "changes"; name: string; client: string | null; note: string | null },
  settingsUrl: string,
): Mail {
  const who = answer.client ? `${answer.name} (${answer.client})` : answer.name;
  const what = `${c.theme} on ${c.domain}`;
  const paragraphs =
    answer.decision === "approved"
      ? [`${who} approved ${what}.`, "Approving does not publish it: it goes live only when someone on your team publishes it."]
      : [`${who} asked for changes to ${what}.`];
  if (answer.note) paragraphs.push(`Their note:\n${answer.note}`);
  const subject = answer.decision === "approved" ? `${answer.name} approved ${what}` : `${answer.name} asked for changes to ${what}`;
  return build(subject, paragraphs, { label: "Open the campaign", url: c.url }, c.agency, settingsUrl);
}

/** Things worth checking before a campaign starts. */
export interface StartWarnings {
  /** Days since the script was last seen on the site; null if never seen; undefined if seen lately. */
  scriptDays?: number | null;
  /** The client's name, when the campaign is a client's and is not approved as it is now. */
  notApprovedBy?: string;
  /** True when the client's approval was for an earlier version. */
  changedSinceApproval?: boolean;
}

/** A published campaign starts within a day. */
export function startingEmail(c: AlertCampaign, run: { start: number; end: number; now: number }, warn: StartWarnings, settingsUrl: string): Mail {
  const what = `${c.theme} on ${c.domain}`;
  const paragraphs = [
    `${what} starts in ${roughly(run.start - run.now)}, on ${utcWhen(run.start)}, and runs until ${utcWhen(run.end)}.`,
  ];
  const checks: string[] = [];
  if (warn.scriptDays === null) checks.push(`The script has not been detected on ${c.domain} yet, so visitors will not see the theme. Check the script tag is on the site.`);
  else if (warn.scriptDays !== undefined) checks.push(`The script has not been seen on ${c.domain} for ${warn.scriptDays} days. Check the script tag is still on the site.`);
  if (warn.notApprovedBy) {
    checks.push(
      warn.changedSinceApproval
        ? `${warn.notApprovedBy} approved an earlier version. The campaign changed since then.`
        : `${warn.notApprovedBy} has not approved it.`,
    );
  }
  if (checks.length) paragraphs.push(`Before it starts:\n${checks.map((x) => `- ${x}`).join("\n")}`);
  else paragraphs.push("Nothing to do: it goes live on its own.");
  return build(`${what} starts in ${roughly(run.start - run.now)}`, paragraphs, { label: "Open the campaign", url: c.url }, c.agency, settingsUrl);
}

/** A published campaign ends within a day. */
export function endingEmail(c: AlertCampaign, run: { end: number; now: number; nextStart: number | null }, settingsUrl: string): Mail {
  const what = `${c.theme} on ${c.domain}`;
  const paragraphs = [`${what} ends in ${roughly(run.end - run.now)}, on ${utcWhen(run.end)}. The theme removes itself from the site; there is nothing to undo.`];
  paragraphs.push(run.nextStart ? `It repeats every year, so it comes back on ${utcWhen(run.nextStart)}.` : "It does not repeat. To run it again, set new dates on the campaign.");
  return build(`${what} ends in ${roughly(run.end - run.now)}`, paragraphs, { label: "Open the campaign", url: c.url }, c.agency, settingsUrl);
}

/** "Fri, Dec 25": a holiday is a day, not a moment. */
export function utcDay(ms: number): string {
  const d = new Date(ms);
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** A holiday is near and some sites have nothing planned for it (Dec 12). */
export function nudgeEmail(
  n: { agency: string; holiday: string; day: number; now: number; sites: string[]; expected: boolean; plannerUrl: string },
  settingsUrl: string,
): Mail {
  const days = Math.max(1, Math.round((n.day - n.now) / 86_400_000));
  const when = `${n.holiday} is in ${days} ${days === 1 ? "day" : "days"}, on ${utcDay(n.day)}${n.expected ? " (expected date)" : ""}.`;
  const count = n.sites.length;
  const paragraphs = [
    when,
    `${count === 1 ? "This site has" : `These ${count} sites have`} nothing planned for it:\n${n.sites.map((s) => `- ${s}`).join("\n")}`,
    "The planner starts a campaign on one site or all of them in a click, with suggested dates you can change. If a site does not mark this holiday, untick it for that site in the planner and you will not hear about it again.",
  ];
  const subject = `${n.holiday} is in ${days} ${days === 1 ? "day" : "days"}: ${count} ${count === 1 ? "site has" : "sites have"} nothing planned`;
  return build(subject, paragraphs, { label: "Open the planner", url: n.plannerUrl }, n.agency, settingsUrl);
}
