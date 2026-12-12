/**
 * The parts of white label (Dec 12) that emails need, with no imports, so the
 * mailer can use them without depending on the rest of the server code.
 */

export const BRAND_NAME_MAX = 60;

/** What emails need from a brand: the logo as a full address. */
export interface MailBrand {
  name: string;
  logoUrl: string | null;
  colour: string | null;
  hidePlatform: boolean;
}

/** Ink or white, whichever reads better on the brand colour (WCAG relative luminance). */
export function textOn(hex: string): "#ffffff" | "#0f1430" {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast with white is 1.05 / (lum + 0.05); with ink (#0f1430, luminance ~0.008) it is (lum + 0.05) / 0.058.
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.058 ? "#ffffff" : "#0f1430";
}

/**
 * The sender for a client email: the agency's name with the platform's own
 * address, which is the only one verified to send. `MAIL_FROM` is
 * `Name <address>` or a bare address.
 */
export function brandedFrom(mailFrom: string, brand: MailBrand | undefined): string {
  if (!brand) return mailFrom;
  const address = /<([^>]+)>\s*$/.exec(mailFrom)?.[1] ?? mailFrom.trim();
  // Line breaks become spaces, and characters that end or split a name in an address are dropped.
  const name = brand.name
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/["<>\\,;:]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, BRAND_NAME_MAX);
  if (!name) return mailFrom;
  return `"${brand.hidePlatform ? name : `${name} via themejs`}" <${address}>`;
}
