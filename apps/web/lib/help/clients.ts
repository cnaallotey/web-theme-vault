import { APPROVAL_TTL_MS, INVITE_TTL_MS, PREVIEW_TTL_SECONDS } from "../server";
import type { Article } from "./types";

/**
 * The guide for an agency's clients (Dec 12): written for someone who has
 * never used themejs and was sent a link by their agency.
 */

const days = (ms: number) => Math.round(ms / 86_400_000);

export const CLIENTS: Article[] = [
  {
    slug: "client-guide",
    section: "clients",
    title: "A guide for clients",
    summary: "Your agency uses themejs for your site's holiday themes. Here is what you can see and do.",
    keywords: ["client", "guide", "agency", "what is"],
    body: () => [
      { p: "Your agency uses themejs to put holiday themes on your website for set dates: a banner, a festive effect, small decorations, perhaps a popup with a promo code. Each one is a **campaign**, and it takes itself off your site when it ends." },
      { p: "You do not need an account to approve a campaign. Your agency may also invite you to your own client pages, where you see all your sites' campaigns in one place." },
      { h2: "What you can do" },
      { ul: [
        "See your campaigns on your real website before anyone else does. [Reviewing a campaign](/help/client-review)",
        "Approve a campaign, or ask for changes with a note. [Approving or asking for changes](/help/client-review#approve-or-ask-for-changes)",
        "See how campaigns did: views, clicks and copied codes. [Reading results](/help/client-results)",
      ] },
      { h2: "What you cannot do" },
      { p: "Client pages are read only. You cannot change a campaign, publish it or switch it off; your agency does that. If something needs to change quickly, contact your agency directly." },
      { h2: "Your privacy, and your visitors'" },
      { p: "themejs puts no cookies on your visitors and stores nothing about them, only counts per day. See [Privacy and data](/help/privacy)." },
    ],
  },
  {
    slug: "client-sign-in",
    section: "clients",
    title: "Signing in to your client pages",
    summary: "How the invitation and sign-in links work, with no password to remember.",
    keywords: ["sign in", "login", "invitation", "email", "link", "password"],
    body: () => [
      { p: `Your agency invites you by email. The invitation link works for ${days(INVITE_TTL_MS)} days; if it has run out, ask your agency to send a new one.` },
      { p: "After that, sign in on the [client sign-in page](/client/signin) with the same email address. You get an email with a link that signs you in. There is no password." },
      { ul: ["The link works once and only for a short time, so use it soon after it arrives.", "Not in your inbox? Check spam, and that you typed the address your agency invited.", "Sign out from the top of the client pages when you use a shared computer."] },
      { p: "You see only the sites your agency has put under your name. If one is missing, ask your agency." },
    ],
  },
  {
    slug: "client-review",
    section: "clients",
    title: "Reviewing and approving a campaign",
    summary: "Preview a campaign on your own site, then approve it or ask for changes.",
    keywords: ["approve", "approval", "review", "preview", "changes", "feedback"],
    body: () => [
      { p: "Your agency sends you an approval link, or you open the campaign from your client pages." },
      { h2: "See it on your site" },
      { p: `The page lists what the campaign is: the site, the theme and the dates. Its preview button opens your real website with the campaign showing, marked "Theme preview". Only you see it; your visitors do not. A preview lasts ${PREVIEW_TTL_SECONDS / 3600} hours; open it again from the link if it stops.` },
      { p: "Look at it on your phone as well as a computer, and try the banner's link and any promo code." },
      { h2: "Approve or ask for changes" },
      { p: "Back on the approval page, type your name and choose **Approve it** or **Ask for changes**, then press **Approve** or **Send to the agency**. With changes, say what you would like in the note. Your agency is told straight away." },
      { p: "An approval covers the version you saw. If your agency changes the campaign afterwards, they can see it needs approving again, and may send you a new link." },
      { note: `An approval link works for ${days(APPROVAL_TTL_MS)} days, and your agency can stop it sooner. If it says it no longer works, ask them for a new one.` },
    ],
  },
  {
    slug: "client-results",
    section: "clients",
    title: "Reading results",
    summary: "What the numbers on a campaign mean.",
    keywords: ["results", "views", "clicks", "numbers", "report"],
    body: () => [
      { p: "Open a campaign on your client pages to see its **Results**: totals, then a row per day (days run midnight to midnight UTC)." },
      { table: { head: ["Number", "What it counts"], rows: [
        ["Banner views", "Page views where the banner was shown, estimated from 1 in 10 of them. Counted from 12 December 2026."],
        ["Banner clicks", "Clicks on the banner's link."],
        ["Popup views", "Times the popup opened, estimated the same way."],
        ["Popup button clicks", "Clicks on the popup's button, with the share of popup views that led to one."],
        ["Codes copied", "Times someone pressed copy on a promo code."],
      ] } },
      { p: "Each is counted at most once per page view, previews never count, and nothing about who your visitors are is stored. Copied codes are not the same as orders: your shop's own reports show which codes were used." },
      { p: "**Download as CSV** under the results saves them as a file, one row per day, to open in a spreadsheet." },
    ],
  },
];
