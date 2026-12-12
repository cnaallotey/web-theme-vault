/**
 * Theme check errors in plain words (Dec 12). checkTheme reports problems as
 * `theme.banner.link.url: must be an absolute http or https URL`, which is
 * right for logs and tests but not for owners. This turns each into the
 * editor section it belongs to, the field's name and a sentence, and keeps the
 * path (without `theme.`) so the editor can show it next to the field.
 */

export type ThemeSectionId = "accent" | "banner" | "countdown" | "popup" | "effect" | "ornaments" | "elements" | "logo" | "general";

export interface ThemeProblem {
  /** Where it is, e.g. `banner.link.url` or `ornaments[1].size`. */
  path: string;
  section: ThemeSectionId;
  /** The field as owners know it, e.g. "Banner link address". */
  field: string;
  /** The whole sentence, e.g. "Banner link address must start with https:// or http://." */
  text: string;
}

const SECTION_OF: Record<string, ThemeSectionId> = {
  accent: "accent",
  banner: "banner",
  countdown: "countdown",
  popup: "popup",
  particles: "effect",
  ornaments: "ornaments",
  elements: "elements",
  logo: "logo",
};

/** Field names by path, list positions written as `[]`. */
const FIELDS: Record<string, string> = {
  accent: "Accent colour",
  banner: "Banner",
  "banner.text": "Banner text",
  "banner.messages": "Banner messages",
  "banner.link": "Banner link",
  "banner.link.url": "Banner link address",
  "banner.link.label": "Banner link text",
  "banner.background": "Banner background",
  "banner.background2": "Banner gradient colour",
  "banner.color": "Banner text colour",
  "banner.borderColor": "Banner edge line",
  "banner.linkBackground": "Banner button colour",
  "banner.linkColor": "Banner button text",
  "banner.messageSeconds": "Seconds per message",
  "banner.delay": "Banner wait before showing",
  "banner.promo": "Banner promo code",
  "banner.promo.code": "Banner promo code",
  "banner.promo.label": "Words before the banner's code",
  "banner.scrolls": "Banner scrolling",
  "banner.font": "Banner font",
  "banner.icon": "Banner icon",
  countdown: "Countdown",
  "countdown.label": "Countdown label",
  "countdown.target": "Countdown date",
  "countdown.endText": "Countdown message at zero",
  "countdown.boxBackground": "Countdown box colour",
  "countdown.boxColor": "Countdown box text",
  popup: "Popup",
  "popup.title": "Popup title",
  "popup.text": "Popup text",
  "popup.link": "Popup button",
  "popup.link.url": "Popup button address",
  "popup.link.label": "Popup button text",
  "popup.delay": "Popup wait (seconds)",
  "popup.scroll": "Popup scroll point",
  "popup.promo": "Popup promo code",
  "popup.promo.code": "Popup promo code",
  "popup.promo.label": "Words before the popup's code",
  "popup.background": "Popup background",
  "popup.color": "Popup text colour",
  "popup.buttonBackground": "Popup button colour",
  "popup.buttonColor": "Popup button text",
  "popup.font": "Popup font",
  "popup.icon": "Popup icon",
  particles: "Effect",
  "particles.area": "Effect area",
  "particles.stopAfter": "Effect stop time",
  "particles.colors": "Effect colours",
  "particles.color": "Effect colour",
  "particles.opacity": "Effect opacity",
  ornaments: "Ornaments",
  elements: "Site elements",
  logo: "Holiday logo",
  "logo.image": "Holiday logo picture",
  "logo.selector": "Holiday logo ID or class",
};

/** Field names inside one ornament or site element. */
const ITEM_FIELDS: Record<string, string> = {
  selector: "ID or class",
  size: "size",
  unit: "size unit",
  image: "picture",
  rotate: "rotation",
  offsetX: "move right",
  offsetY: "move down",
  colors: "colours",
  anchor: "position",
  opacity: "opacity",
  art: "picture",
  target: "place",
  speed: "motion speed",
  motion: "motion",
  decoration: "decoration",
  "style.background": "background",
  "style.color": "text colour",
  "style.borderColor": "border colour",
  "style.borderWidth": "border width",
  "style.borderRadius": "corner radius",
  "style.letterSpacing": "letter spacing",
  "style.hoverBackground": "hover background",
  "style.hoverColor": "hover text",
  "style.hoverBorderColor": "hover border",
  "style.focusColor": "keyboard focus ring",
  "style.shadowColor": "shadow colour",
  "style.decorationColor": "decoration colour",
  "style.underlineColor": "underline colour",
  "style.font": "font",
};

/** Validator wording turned into everyday wording. */
const REWORDS: [RegExp, string][] = [
  [/^must be an absolute http or https URL$/, "must start with https:// or http://"],
  [/^must be a hex colour$/, "must be a colour like #c62828"],
  [/^must be 1 to (\d+) characters( of plain text)?$/, "needs between 1 and $1 characters"],
  [/^needs a banner to show in$/, "needs the banner switched on"],
  [/^banner needs a banner to fall in$/, "is set to the banner, which is switched off"],
  [/^is needed to show text at zero$/, "is empty: write the message to show at zero"],
];

const humanize = (s: string) => s.replace(/\[\d+\]/g, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\./g, " ").toLowerCase();

function fieldName(path: string): string {
  const exact = FIELDS[path];
  if (exact) return exact;
  const item = /^(ornaments|elements)\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (item) {
    const n = Number(item[2]) + 1;
    const what = item[1] === "ornaments" ? `Ornament ${n}` : `Site element ${n}`;
    if (!item[3]) return what;
    return `${what}: ${ITEM_FIELDS[item[3]] ?? humanize(item[3])}`;
  }
  const list = /^(particles\.colors)\[(\d+)\]$/.exec(path);
  if (list) return `Effect colour ${Number(list[2]) + 1}`;
  const top = path.split(/[.[]/)[0] ?? "";
  const base = FIELDS[top];
  return base ? `${base} ${humanize(path.slice(top.length))}`.trim() : humanize(path) || "The theme";
}

/** One raw checkTheme error, as owners should read it. */
export function describeThemeProblem(raw: string): ThemeProblem {
  const at = raw.indexOf(": ");
  const rawPath = at >= 0 ? raw.slice(0, at) : "theme";
  const rawMessage = at >= 0 ? raw.slice(at + 2) : raw;
  // Themes are checked as `theme`; a campaign's copy as `settings`.
  const path = rawPath.replace(/^(?:theme|settings)\.?/, "");
  const section = SECTION_OF[path.split(/[.[]/)[0] ?? ""] ?? "general";
  let message = rawMessage;
  for (const [re, to] of REWORDS) {
    if (re.test(message)) {
      message = message.replace(re, to);
      break;
    }
  }
  const field = fieldName(path);
  const text = `${field} ${message}`.replace(/\s+/g, " ").trim();
  return { path, section, field, text: /[.!?]$/.test(text) ? text : `${text}.` };
}

/** Every error, as plain sentences. */
export const describeThemeProblems = (errors: readonly string[]): ThemeProblem[] => errors.map(describeThemeProblem);
