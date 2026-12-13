import { isUploadImageKey } from "@theme/shared";
import { accountPlan, assertPaidFeature, PLANS, type Plan } from "./plans";
import { normalizeEmail } from "./auth";
import { AppError, notFound } from "./errors";
import { type MailBrand } from "./brand-mail";
import type { AppVars, Bindings } from "./types";

export { brandedFrom, textOn, type MailBrand } from "./brand-mail";

/**
 * White label (Dec 12): how an agency appears to its clients. Used on the
 * client pages, approval links and the emails clients get. The dashboard, the
 * team's emails and the help centre stay as they are. Visitors to a site never
 * see the platform's name either way.
 */

export const BRAND_LIMITS = { name: 60, contact: 200 } as const;
const COLOUR = /^#[0-9a-f]{6}$/;

/** What the owner typed, as saved. Empty fields mean the default. */
export interface BrandSettings {
  name: string | null;
  logo: string | null;
  colour: string | null;
  contact: string | null;
  hidePlatform: boolean;
}

/** How a client sees the agency. */
export interface Brand {
  /** The brand name, or the account's own name. */
  name: string;
  /** An image key from the account's files. */
  logo: string | null;
  colour: string | null;
  contact: { href: string; label: string } | null;
  /** Leave out "made with themejs" and the platform's help link. */
  hidePlatform: boolean;
}

interface Row {
  name: string;
  plan: Plan;
  brand_name: string | null;
  brand_logo: string | null;
  brand_colour: string | null;
  brand_contact: string | null;
  brand_hide_platform: number;
}
const COLUMNS =
  "a.name, a.plan, a.brand_name, a.brand_logo, a.brand_colour, a.brand_contact, a.brand_hide_platform";

/** "hello@agency.com" -> a mailto link; "https://agency.com/contact" -> that address. Anything else is not a contact. */
export function contactLink(value: string | null): Brand["contact"] {
  if (!value) return null;
  if (value.startsWith("https://")) {
    try {
      const u = new URL(value);
      return u.protocol === "https:" && u.hostname.includes(".")
        ? {
            href: u.href,
            label: u.host + (u.pathname === "/" ? "" : u.pathname),
          }
        : null;
    } catch {
      return null;
    }
  }
  const email = normalizeEmail(value);
  return email ? { href: `mailto:${email}`, label: email } : null;
}

/** White label is for paid plans (Dec 13): on the trial, clients see the account's name and the themejs look. */
const toBrand = (r: Row): Brand =>
  PLANS[r.plan].whiteLabel ? branded(r) : { name: r.name, logo: null, colour: null, contact: null, hidePlatform: false };

const branded = (r: Row): Brand => ({
  name: r.brand_name ?? r.name,
  logo: isUploadImageKey(r.brand_logo) ? r.brand_logo : null,
  colour: r.brand_colour && COLOUR.test(r.brand_colour) ? r.brand_colour : null,
  contact: contactLink(r.brand_contact),
  hidePlatform: r.brand_hide_platform === 1,
});

export async function getBrandSettings(
  env: Bindings,
  accountId: string,
): Promise<BrandSettings & { accountName: string }> {
  const r = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM accounts a WHERE a.id = ?`,
  )
    .bind(accountId)
    .first<Row>();
  if (!r) throw notFound("Account");
  return {
    accountName: r.name,
    name: r.brand_name,
    logo: r.brand_logo,
    colour: r.brand_colour,
    contact: r.brand_contact,
    hidePlatform: r.brand_hide_platform === 1,
  };
}

const oneLine = (v: unknown) =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "";

/**
 * Saves the brand. The logo must be a picture in the account's own files; the
 * colour a six-digit hex colour; the contact an email address or an https
 * address. Every field may be left empty for the default.
 */
export async function saveBrandSettings(
  env: Bindings,
  accountId: string,
  input: Record<string, unknown>,
): Promise<Brand> {
  assertPaidFeature(await accountPlan(env, accountId), "whiteLabel", "White label");
  const errors: string[] = [];
  const name = oneLine(input.name);
  if (name.length > BRAND_LIMITS.name)
    errors.push(`Use up to ${BRAND_LIMITS.name} characters for the name.`);
  if (/[<>"]/.test(name)) errors.push('The name cannot contain < > or ".');
  const colour = oneLine(input.colour).toLowerCase();
  if (colour && !COLOUR.test(colour))
    errors.push("Choose a colour like #1f8a5b.");
  const contact = oneLine(input.contact);
  if (
    contact.length > BRAND_LIMITS.contact ||
    (contact && !contactLink(contact))
  )
    errors.push("Give an email address or an address starting with https://.");
  const logo = oneLine(input.logo);
  if (logo) {
    const own =
      isUploadImageKey(logo) &&
      (await env.DB.prepare(
        "SELECT 1 FROM uploads WHERE account_id = ? AND key = ? AND kind = 'image'",
      )
        .bind(accountId, logo)
        .first());
    if (!own) errors.push("Choose a picture from your files for the logo.");
  }
  if (errors.length) throw new AppError("invalid", errors[0]!, errors);
  // An email address is kept in its usual form; an https address as typed.
  const link = contactLink(contact);
  const storedContact = link
    ? link.href.startsWith("mailto:")
      ? link.label
      : contact
    : null;

  const r = await env.DB.prepare(
    `UPDATE accounts SET brand_name = ?2, brand_logo = ?3, brand_colour = ?4, brand_contact = ?5, brand_hide_platform = ?6 WHERE id = ?1
     RETURNING name, plan, brand_name, brand_logo, brand_colour, brand_contact, brand_hide_platform`,
  )
    .bind(
      accountId,
      name || null,
      logo || null,
      colour || null,
      storedContact,
      input.hidePlatform ? 1 : 0,
    )
    .first<Row>();
  if (!r) throw notFound("Account");
  return toBrand(r);
}

export async function brandOf(
  env: Bindings,
  accountId: string,
): Promise<Brand> {
  const r = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM accounts a WHERE a.id = ?`,
  )
    .bind(accountId)
    .first<Row>();
  if (!r) throw notFound("Account");
  return toBrand(r);
}

/** The brand of the agency behind a campaign, for the client and approval pages. */
export async function brandOfCampaign(
  env: Bindings,
  campaignId: string,
): Promise<Brand> {
  const r = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM campaigns c JOIN sites s ON s.id = c.site_id JOIN accounts a ON a.id = s.account_id WHERE c.id = ?`,
  )
    .bind(campaignId)
    .first<Row>();
  if (!r) throw notFound("Campaign");
  return toBrand(r);
}

/**
 * The brand for a client person's pages and sign-in emails: their agency's,
 * when every client they were invited to belongs to the same agency. Someone
 * invited by two agencies sees the neutral pages, so no agency's name is shown
 * to another's client.
 */
export async function brandForClientEmail(
  env: Bindings,
  email: string,
): Promise<Brand | null> {
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT ${COLUMNS} FROM client_members m JOIN clients cl ON cl.id = m.client_id JOIN accounts a ON a.id = cl.account_id WHERE m.email = ?`,
  )
    .bind(email)
    .all<Row>();
  return results.length === 1 ? toBrand(results[0]!) : null;
}

/**
 * A brand for an email. The logo needs the delivery host's address, read from
 * the Worker's settings when the caller has them (`env` with DELIVERY_ORIGIN).
 */
export const mailBrand = (b: Brand, env: object): MailBrand => {
  const origin = (env as Partial<AppVars>).DELIVERY_ORIGIN;
  return {
    name: b.name,
    // Email programs show PNG, JPEG and GIF; SVG and WebP are left out of emails.
    logoUrl:
      origin && b.logo && /\.(png|jpe?g|gif)$/.test(b.logo)
        ? `${origin}/v1/assets/${b.logo}`
        : null,
    colour: b.colour,
    hidePlatform: b.hidePlatform,
  };
};
