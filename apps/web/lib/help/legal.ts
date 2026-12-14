import { ACTIVITY_KEEP_DAYS, PLANS, TRIAL_DAYS } from "../server";
import type { Block, HelpContext } from "./types";

/**
 * The privacy policy and terms (Dec 13): drafts written from what the product
 * does, for the owner to review before launch ("use recommended, will review
 * later"). Placeholders are marked [PLACEHOLDER: …]. Data, drawn by HelpBody.
 */

export interface LegalPage {
  title: string;
  summary: string;
  body: (c: HelpContext) => Block[];
}

const DRAFT: Block = {
  note: "Draft for review (13 December 2026). Clientra has not yet approved this text, and it is not legal advice. Parts marked PLACEHOLDER are still to be filled in.",
  tone: "warn",
};

export const PRIVACY: LegalPage = {
  title: "Privacy policy",
  summary: "What themejs collects, why, who else handles it and how long it is kept.",
  body: () => [
    DRAFT,
    { p: "themejs is part of Clientra. It lets businesses and agencies design holiday themes and show them on their own websites. This policy covers the dashboard, the script on your website, the Shopify app and the WordPress plugin." },
    { p: "Contact: [PLACEHOLDER: privacy contact email]. Clientra's registered address: [PLACEHOLDER: company name and address]." },
    { h2: "People who use the dashboard" },
    { ul: [
      "**Account details**: the account name, and the email address of each person on the team and each client person invited. Used to sign you in and send the emails you ask for (sign-in links, invitations, approval requests and alerts).",
      "**Sign-in**: a cookie that keeps you signed in. No advertising or tracking cookies.",
      "**What you make**: sites, themes, campaigns, files you upload, brand settings and clients. Kept until you delete them or the account.",
      `**Activity log**: who changed what and when, kept for ${ACTIVITY_KEEP_DAYS} days.`,
      "**Billing**: your plan and its status. Payments go through Chargebee, which takes card payments through Paystack. themejs never sees or stores your card number.",
    ] },
    { h2: "Visitors to your website" },
    { p: "The script sets no cookies and sends nothing about the visitor: no address, identifier, page address or referrer. It sends an occasional install ping with only the site ID, and counts of banner and popup views and clicks per campaign and day. Views are counted for 1 in 10 page views and estimated. See [Privacy and data](/help/privacy) for exactly what it sends and stores in the browser." },
    { h2: "Theme suggestions" },
    { p: "When someone on a paid plan scans a page of their own site for a theme suggestion, the scan sends an outline of that page to Anthropic, which makes the suggestion with its Claude models. The outline holds the page's layout, colours, fonts and element names, how its buttons, links, product cards and form fields look, and a few words from its headings, buttons and menu, cut short. It never holds prices, product lists, form fields or anything typed into the page. The theme's name and the site's coming holidays go with it." },
    { p: "Before an account's first scan, someone in the account agrees to this, and themejs records who and when. themejs keeps a count of suggestions for the monthly limit, not the outline. Anthropic handles the outline under its commercial terms: see [Anthropic's privacy policy](https://www.anthropic.com/legal/privacy) and [commercial terms](https://www.anthropic.com/legal/commercial-terms)." },
    { h2: "Who else handles data" },
    { table: { head: ["Service", "What for", "What it handles"], rows: [
      ["Cloudflare", "Hosting the dashboard, the script, the database and files", "Everything above"],
      ["Resend", "Sending emails", "Email addresses and the email's contents"],
      ["Chargebee", "Plans, invoices and the billing page", "The account ID, the owner's email, the plan and invoices"],
      ["Paystack", "Card payments, through Chargebee", "Card details, entered on their pages"],
      ["Anthropic", "Theme suggestions", "Page outlines, as described above"],
      ["Shopify", "The Shopify app, if you use it", "The shop's address and the site ID you paste"],
    ] } },
    { h2: "How long data is kept" },
    { ul: [
      "Account data, until the account is deleted. [PLACEHOLDER: how an owner deletes the account, and how long backups keep it.]",
      `Activity log entries, ${ACTIVITY_KEEP_DAYS} days.`,
      "Report counts, for as long as the campaign exists.",
      "Invoices, as long as tax law requires, by Chargebee.",
    ] },
    { h2: "Your rights" },
    { p: "You can ask to see, correct, export or delete your data by writing to [PLACEHOLDER: privacy contact email]. [PLACEHOLDER: the laws that apply, such as Ghana's Data Protection Act, 2012 (Act 843) and the GDPR, and the supervisory authority to complain to.]" },
  ],
};

export const TERMS: LegalPage = {
  title: "Terms of service",
  summary: "The agreement for using themejs: accounts, plans, payments and your content.",
  body: () => [
    DRAFT,
    { p: "These terms are between you and Clientra [PLACEHOLDER: company name and address], which runs themejs. By making an account you agree to them on behalf of yourself and the business you sign up for." },
    { h2: "The service" },
    { p: "themejs lets you design holiday themes and show them on websites you own or manage, through a script, the Shopify app or the WordPress plugin. Only add sites you have the right to change." },
    { h2: "Trial, plans and payment" },
    { ul: [
      `A new account has a free ${TRIAL_DAYS}-day trial with up to ${PLANS.trial.sites} sites, without white label or theme suggestions. No card is needed.`,
      `Paid plans: Shop (${PLANS.shop.prices!.month} or ${PLANS.shop.prices!.year}, ${PLANS.shop.sites} site) and Agency (${PLANS.agency.prices!.month} or ${PLANS.agency.prices!.year}, up to ${PLANS.agency.sites} sites), in US dollars, paid in advance by card through Chargebee and Paystack.`,
      "Plans renew until cancelled. A cancelled plan runs to the end of the period paid for. [PLACEHOLDER: refund policy.]",
      "When a trial or plan ends, your sites keep working but themes stop showing on them. Nothing in the account is deleted, and choosing a plan brings the themes back.",
      "[PLACEHOLDER: taxes, and how price changes are announced.]",
    ] },
    { h2: "Your content" },
    { p: "You keep the rights to what you upload and make. You let themejs store and show it as needed to run the service. Do not upload anything you do not have the right to use, or anything unlawful, misleading or harmful." },
    { h2: "Theme suggestions" },
    { p: "Suggestions are made automatically and can be wrong or look wrong on pages you did not scan. Nothing is applied until you choose to, and nothing goes live until you publish. Check a theme on your site with a preview link before publishing it." },
    { h2: "Acceptable use" },
    { ul: [
      "Do not use themejs to deceive visitors, collect their personal data, or get around the security of any site.",
      "Do not try to break, overload or reverse-engineer the service, or reach other accounts' data.",
      "We may suspend an account that breaks these terms. [PLACEHOLDER: notice and appeal.]",
    ] },
    { h2: "Availability and liability" },
    { p: "[PLACEHOLDER: service availability, warranty disclaimer, limit of liability, the law that governs these terms and where disputes are heard.]" },
    { h2: "Changes" },
    { p: "We may change these terms and will tell account owners by email at least [PLACEHOLDER: number] days before a change that matters takes effect." },
  ],
};
