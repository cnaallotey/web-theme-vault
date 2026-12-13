import {
  applySuggestion,
  type HolidayKey,
  foundPart,
  parseOutline,
  readableOn,
  sanitizeSuggestion,
  type PageOutline,
  type Suggestion,
  type ThemeDocument,
} from "@theme/shared";
import { getCampaign } from "./campaigns";
import { AppError } from "./errors";
import { newId } from "./ids";
import type { PickPlace } from "./pick";
import { getPlanner } from "./planner";
import { accountPlan, assertPaidFeature } from "./plans";
import { getSite } from "./sites";
import { getTheme } from "./themes";
import type { Bindings } from "./types";

/**
 * Theme suggestions from a page scan (Dec 12, spec: "Proposed: theme
 * suggestions from a page scan"). The owner scans a page of their own site;
 * the outline comes here, goes to Claude, and the answer is checked against
 * the outline before the editor shows it as unsaved changes.
 *
 * Off unless SUGGEST_MODE says otherwise. "local" makes a simple suggestion
 * from the page's own colours without AI, on localhost only, so the flow can
 * be tried without an Anthropic account. "claude" needs ANTHROPIC_API_KEY.
 */

/** Suggestions an account may ask for each calendar month (UTC). Placeholder: see the open question in spec.md. */
export const SUGGEST_MONTHLY_LIMIT = 20;
/** Placeholder: see the open question in spec.md. */
export const DEFAULT_SUGGEST_MODEL = "claude-opus-5-5";

interface SuggestVars {
  APP_ORIGIN?: string;
  /** "off" (default), "local" (localhost only, no AI) or "claude". */
  SUGGEST_MODE?: string;
  /** Secret, for "claude". */
  ANTHROPIC_API_KEY?: string;
  /** The Claude model; DEFAULT_SUGGEST_MODEL when left out. */
  SUGGEST_MODEL?: string;
}

export type SuggestConfig = { mode: "off"; problem?: string } | { mode: "local" } | { mode: "claude"; apiKey: string; model: string };

const isLocalOrigin = (o: string | undefined) => !!o && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);

/** Which kind of suggestion runs, from the Worker's settings. A missing key turns suggestions off with the reason. */
export function suggestConfig(envIn: object): SuggestConfig {
  const env = envIn as SuggestVars;
  const mode = env.SUGGEST_MODE ?? "off";
  if (mode === "local") return isLocalOrigin(env.APP_ORIGIN) ? { mode: "local" } : { mode: "off", problem: "Local suggestions only work on localhost." };
  if (mode !== "claude") return { mode: "off" };
  const apiKey = env.ANTHROPIC_API_KEY ?? "";
  if (!/^sk-ant-/.test(apiKey)) return { mode: "off", problem: "ANTHROPIC_API_KEY is missing." };
  return { mode: "claude", apiKey, model: env.SUGGEST_MODEL || DEFAULT_SUGGEST_MODEL };
}

/** The first moment of this calendar month, UTC, as stored dates are written. */
const monthStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

export interface SuggestUsage {
  used: number;
  limit: number;
}

export async function suggestUsage(env: Bindings, accountId: string, now = new Date()): Promise<SuggestUsage> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM theme_suggestions WHERE account_id = ? AND created_at >= ?")
    .bind(accountId, monthStart(now))
    .first<{ n: number }>();
  return { used: row?.n ?? 0, limit: SUGGEST_MONTHLY_LIMIT };
}

/** What the editor needs to show the Suggest button, or why it cannot. */
export interface SuggestInfo extends SuggestUsage {
  /** Suggestions are switched on for this dashboard. */
  available: boolean;
  /** The account's plan includes them: paid plans only (Dec 13). */
  included: boolean;
  /** Someone in the account has agreed to page outlines being sent to Anthropic (Dec 13). */
  agreed: boolean;
}

export async function suggestInfo(env: Bindings & object, accountId: string, now = new Date()): Promise<SuggestInfo> {
  const config = suggestConfig(env);
  const [plan, agreement] = await Promise.all([
    accountPlan(env, accountId),
    env.DB.prepare("SELECT suggest_agreed_at FROM accounts WHERE id = ?").bind(accountId).first<{ suggest_agreed_at: string | null }>(),
  ]);
  const base = { included: plan.info.suggestions, agreed: !!agreement?.suggest_agreed_at };
  if (config.mode === "off") return { available: false, ...base, used: 0, limit: SUGGEST_MONTHLY_LIMIT };
  return { available: true, ...base, ...(await suggestUsage(env, accountId, now)) };
}

/**
 * The one-time agreement before an account's first scan (Dec 13): the page
 * outline, with a few of its words, is sent to Anthropic. Who agreed and when
 * is kept; the first agreement stands.
 */
export async function agreeToSuggestions(env: Bindings, accountId: string, userId: string, now = new Date()): Promise<void> {
  await env.DB.prepare("UPDATE accounts SET suggest_agreed_at = ?, suggest_agreed_by = ? WHERE id = ? AND suggest_agreed_at IS NULL").bind(now.toISOString(), userId, accountId).run();
}

/** Refuses a scan or a suggestion when the plan does not include them or nobody has agreed yet. */
export async function assertSuggestAllowed(env: Bindings, accountId: string): Promise<void> {
  assertPaidFeature(await accountPlan(env, accountId), "suggestions", "Theme suggestions");
  const row = await env.DB.prepare("SELECT suggest_agreed_at FROM accounts WHERE id = ?").bind(accountId).first<{ suggest_agreed_at: string | null }>();
  if (!row?.suggest_agreed_at) throw new AppError("forbidden", "Agree to how scans work first, under Suggest from my site.");
}

/** What a suggestion is made for, and the theme it starts from. */
export interface SuggestContext {
  /** The theme's name, as the owner wrote it: the occasion, like "Christmas sale". */
  occasion: string;
  doc: ThemeDocument;
  domain: string;
  /** The site's coming marked holidays, soonest first (Dec 13): the suggestion may pick one. */
  holidays: { key: HolidayKey; name: string; day: string }[];
}

/** How many coming holidays are sent, and how far ahead. */
const SUGGEST_HOLIDAYS = 4;
const SUGGEST_HOLIDAY_DAYS = 120;

async function comingHolidays(env: Bindings, accountId: string, siteId: string, now: Date): Promise<SuggestContext["holidays"]> {
  const plan = await getPlanner(env, accountId, now, { siteId, days: SUGGEST_HOLIDAY_DAYS });
  return plan.slice(0, SUGGEST_HOLIDAYS).map((e) => ({ key: e.key, name: e.name, day: new Date(e.day).toISOString().slice(0, 10) }));
}

async function loadContext(env: Bindings, accountId: string, place: PickPlace, now: Date): Promise<SuggestContext> {
  if ("campaignId" in place) {
    const campaign = await getCampaign(env, accountId, place.campaignId, now);
    const [site, theme] = await Promise.all([getSite(env, accountId, campaign.siteId), getTheme(env, accountId, campaign.themeId).catch(() => null)]);
    return { occasion: theme?.name ?? "Holiday campaign", doc: campaign.settings, domain: site.domain, holidays: await comingHolidays(env, accountId, site.id, now) };
  }
  const [theme, site] = await Promise.all([getTheme(env, accountId, place.themeId), getSite(env, accountId, place.siteId)]);
  if (!theme.own) throw new AppError("forbidden", "Copy this built-in theme first, then ask for a suggestion for your copy.");
  return { occasion: theme.name, doc: theme.document, domain: site.domain, holidays: await comingHolidays(env, accountId, site.id, now) };
}

/** What a suggester returns: its answer, unchecked, and what it cost. */
export interface SuggesterResult {
  answer: unknown;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
}

export type Suggester = (outline: PageOutline, context: SuggestContext) => Promise<SuggesterResult>;

const NEUTRAL = /^#(?:f[0-9a-f]f[0-9a-f]f[0-9a-f]|[0-2][0-9a-f][0-2][0-9a-f][0-2][0-9a-f])$/;

/**
 * "local" mode: a plain suggestion from the page's own colours, made without
 * AI, so the whole flow can be tried on localhost. Not meant to be clever.
 */
export const localSuggester: Suggester = async (outline, context) => {
  const header = foundPart(outline, "header");
  const button = foundPart(outline, "primary-button");
  const brand = button?.background ?? outline.palette.find((c) => !NEUTRAL.test(c)) ?? header?.background ?? "#c62828";
  const base = header?.background && header.background !== "#ffffff" ? header.background : brand;
  const arts = [...new Set((context.doc.ornaments ?? []).map((o) => o.art).filter((a) => a !== "picture"))];
  const ornaments = (["logo", "primary-button"] as const)
    .filter((t) => foundPart(outline, t))
    .map((target, i) => ({ art: arts[i] ?? arts[0] ?? "star", target, name: null, anchor: "top-right", why: `Placed on your ${target === "logo" ? "logo" : "main button"}, which the scan found.` }));
  return {
    answer: {
      summary: "A simple suggestion made from your page's own colours, without AI (local mode).",
      holiday: context.holidays[0] ? { key: context.holidays[0].key, why: `${context.holidays[0].name} is the site's next marked holiday.` } : null,
      accent: brand,
      banner: {
        position: header?.fixed ? "bottom" : "top",
        layout: "full",
        background: base,
        color: readableOn(base),
        buttonBackground: brand,
        buttonColor: readableOn(brand),
        font: null,
        why: header?.fixed ? "Your header stays at the top of the page, so the banner sits at the bottom." : "Your header scrolls away, so the banner can sit at the top.",
      },
      elements: foundPart(outline, "buttons")
        ? [{ target: "buttons", name: null, background: brand, color: readableOn(brand), borderColor: null, radius: button?.radius ?? null, decoration: null, hover: "lift", why: "Uses your main button's colour and corners." }]
        : [],
      ornaments,
      effectColors: [brand, "#ffffff"],
    },
    model: null,
    inputTokens: 0,
    outputTokens: 0,
  };
};

export interface SuggestResult extends SuggestUsage {
  suggestion: Suggestion;
  /** For the activity log: the theme's name and the scanned site. */
  occasion: string;
  domain: string;
}

/**
 * Makes a suggestion for a theme or campaign the account owns, from the
 * outline of a page of the account's own site. Refused when suggestions are
 * off or the month's limit is reached. Each suggestion made is counted, even
 * when it cannot be used, because it was paid for.
 */
export async function suggestTheme(
  env: Bindings & object,
  who: { accountId: string; userId: string | null },
  place: PickPlace,
  rawOutline: unknown,
  suggesters: { claude: (config: Extract<SuggestConfig, { mode: "claude" }>) => Suggester },
  now = new Date(),
): Promise<SuggestResult> {
  const config = suggestConfig(env);
  if (config.mode === "off") throw new AppError("unavailable", "Suggestions are not switched on for this dashboard yet.");
  const outline = parseOutline(rawOutline);
  if (!outline) throw new AppError("invalid", "The scan could not be read. Scan the page again.");
  const context = await loadContext(env, who.accountId, place, now);
  await assertSuggestAllowed(env, who.accountId);
  const usage = await suggestUsage(env, who.accountId, now);
  if (usage.used >= usage.limit) {
    throw new AppError("rate_limited", `This account has used its ${usage.limit} suggestions for this month. More are available from the 1st.`);
  }

  const suggester = config.mode === "local" ? localSuggester : suggesters.claude(config);
  const result = await suggester(outline, context);
  await env.DB.prepare(
    "INSERT INTO theme_suggestions (id, account_id, user_id, mode, model, input_tokens, output_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(newId("sug"), who.accountId, who.userId, config.mode, result.model, result.inputTokens, result.outputTokens, now.toISOString())
    .run();

  const suggestion = sanitizeSuggestion(result.answer, outline, context.holidays.map((h) => h.key));
  if (!suggestion || !applySuggestion(context.doc, suggestion)) {
    throw new AppError("unavailable", "That suggestion could not be used. Try again, or scan a different page.");
  }
  return { suggestion, used: usage.used + 1, limit: usage.limit, occasion: context.occasion, domain: context.domain };
}
