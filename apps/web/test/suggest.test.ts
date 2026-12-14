import { env } from "cloudflare:test";
import { PICK_MESSAGE, type PageOutline } from "@theme/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readPickReply } from "../components/pick-messages";
import { agreeToSuggestions, copyTheme, createCampaign, createSite, suggestConfig, suggestInfo, suggestTheme, suggestUsage, SUGGEST_MONTHLY_LIMIT, type Suggester } from "../lib/server";
import { claudeSuggester, suggestionPrompt, SUGGESTION_SCHEMA } from "../lib/server/suggest-claude";
import { NOW, makeAccount } from "./helpers";

/** Theme suggestions from a page scan (Dec 12). */

const outline: PageOutline = {
  v: 1,
  width: 1280,
  height: 2400,
  background: "#ffffff",
  color: "#1f2937",
  palette: ["#ffffff", "#0f3d2e", "#c8a24a"],
  parts: [
    { part: "logo", count: 1, names: [".site-logo"] },
    { part: "header", count: 1, fixed: true, background: "#0f3d2e", color: "#ffffff", names: ["#masthead"] },
    { part: "primary-button", count: 1, background: "#c8a24a", color: "#111111", radius: 6, names: [".btn-primary"] },
    { part: "buttons", count: 5, names: [".btn"] },
  ],
};

const answer = {
  summary: "Green and gold.",
  holiday: { key: "christmas", why: "The theme is for Christmas." },
  accent: "#c8a24a",
  banner: { position: "bottom", layout: "full", background: "#0f3d2e", color: "#ffffff", buttonBackground: "#c8a24a", buttonColor: "#111111", font: null, why: "Header is fixed." },
  elements: [{ target: "custom", name: ".not-on-the-page", background: "#000000", color: "#ffffff", borderColor: null, radius: null, decoration: null, hover: null, why: "x" }],
  ornaments: [{ art: "star", target: "logo", name: null, anchor: "top-right", why: "A star on the logo." }],
  effectColors: [],
};

const local = { ...env, APP_ORIGIN: "http://localhost:5173", SUGGEST_MODE: "local" };
const claudeEnv = { ...env, SUGGEST_MODE: "claude", ANTHROPIC_API_KEY: "sk-ant-test" };
const fake = (result: unknown = answer) => vi.fn<Suggester>(async () => ({ answer: result, model: "claude-test", inputTokens: 900, outputTokens: 300 }));
const using = (s: Suggester) => ({ claude: () => s });
const never = using(async () => {
  throw new Error("Claude must not be called");
});

let a: { id: string };
let b: { id: string };
let siteA: string;
let themeA: string;
let campaignA: string;

beforeEach(async () => {
  a = await makeAccount("Suggest A");
  b = await makeAccount("Suggest B");
  // Paid plans only, after the one-time agreement (Dec 13).
  await agreeToSuggestions(env, a.id, `usr_${a.id}`, NOW);
  siteA = (await createSite(env, a.id, "suggest-a.example.com", NOW)).id;
  themeA = (await copyTheme(env, a.id, "builtin-christmas", "Christmas sale", NOW)).id;
  campaignA = (await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW)).id;
});

const who = () => ({ accountId: a.id, userId: null });

describe("settings", () => {
  it("are off unless switched on", () => {
    expect(suggestConfig({})).toEqual({ mode: "off" });
    expect(suggestConfig({ SUGGEST_MODE: "yes" })).toEqual({ mode: "off" });
  });

  it("allow local suggestions on localhost only", () => {
    expect(suggestConfig({ SUGGEST_MODE: "local", APP_ORIGIN: "http://localhost:5173" })).toEqual({ mode: "local" });
    expect(suggestConfig({ SUGGEST_MODE: "local", APP_ORIGIN: "https://themejs.example.com" })).toMatchObject({ mode: "off", problem: expect.any(String) });
  });

  it("need an API key for Claude, and use the default model unless one is set", () => {
    expect(suggestConfig({ SUGGEST_MODE: "claude" })).toMatchObject({ mode: "off", problem: "ANTHROPIC_API_KEY is missing." });
    expect(suggestConfig({ SUGGEST_MODE: "claude", ANTHROPIC_API_KEY: "sk-ant-x" })).toEqual({ mode: "claude", apiKey: "sk-ant-x", model: "claude-opus-5-5" });
    expect(suggestConfig({ SUGGEST_MODE: "claude", ANTHROPIC_API_KEY: "sk-ant-x", SUGGEST_MODEL: "claude-sonnet-5-5" })).toMatchObject({ model: "claude-sonnet-5-5" });
  });

  it("hide the editor's button when off", async () => {
    expect(await suggestInfo(env, a.id, NOW)).toEqual({ available: false, included: true, agreed: true, used: 0, limit: SUGGEST_MONTHLY_LIMIT });
    expect(await suggestInfo(local as typeof env, a.id, NOW)).toEqual({ available: true, included: true, agreed: true, used: 0, limit: SUGGEST_MONTHLY_LIMIT });
  });
});

describe("making a suggestion", () => {
  it("is refused when suggestions are off", async () => {
    await expect(suggestTheme(env, who(), { themeId: themeA, siteId: siteA }, outline, never, NOW)).rejects.toMatchObject({ code: "unavailable" });
  });

  it("works in local mode without AI, and counts towards the month", async () => {
    const r = await suggestTheme(local, who(), { themeId: themeA, siteId: siteA }, outline, never, NOW);
    expect(r.suggestion.banner.position).toBe("bottom"); // The header stays at the top.
    expect(r.suggestion.accent).toBe("#c8a24a");
    expect(r.suggestion.ornaments.map((o) => o.target)).toEqual(["logo", "primary-button"]);
    expect(r).toMatchObject({ used: 1, limit: SUGGEST_MONTHLY_LIMIT, occasion: "Christmas sale", domain: "suggest-a.example.com" });
    expect((await suggestUsage(env, a.id, NOW)).used).toBe(1);
  });

  it("sends Claude the outline and the theme, and keeps only what the scan found", async () => {
    const claude = fake();
    const r = await suggestTheme(claudeEnv, who(), { themeId: themeA, siteId: siteA }, outline, using(claude), NOW);
    expect(claude).toHaveBeenCalledWith(outline, expect.objectContaining({ occasion: "Christmas sale", domain: "suggest-a.example.com" }));
    expect(r.suggestion.elements).toEqual([]); // ".not-on-the-page" was not found by the scan.
    expect(r.suggestion.ornaments).toHaveLength(1);
    const row = await env.DB.prepare("SELECT mode, model, input_tokens, output_tokens FROM theme_suggestions WHERE account_id = ?").bind(a.id).first();
    expect(row).toEqual({ mode: "claude", model: "claude-test", input_tokens: 900, output_tokens: 300 });
  });

  it("works for a campaign of the account", async () => {
    const r = await suggestTheme(local, who(), { campaignId: campaignA }, outline, never, NOW);
    expect(r.domain).toBe("suggest-a.example.com");
  });

  it("counts an answer that cannot be used, because it was paid for", async () => {
    await expect(suggestTheme(claudeEnv, who(), { themeId: themeA, siteId: siteA }, outline, using(fake("not json")), NOW)).rejects.toMatchObject({ code: "unavailable" });
    expect((await suggestUsage(env, a.id, NOW)).used).toBe(1);
  });

  it("does not count a request that failed before an answer", async () => {
    const down: Suggester = async () => {
      throw new Error("network");
    };
    await expect(suggestTheme(claudeEnv, who(), { themeId: themeA, siteId: siteA }, outline, using(down), NOW)).rejects.toThrow("network");
    expect((await suggestUsage(env, a.id, NOW)).used).toBe(0);
  });

  it("refuses a scan it cannot read, before calling Claude", async () => {
    await expect(suggestTheme(claudeEnv, who(), { themeId: themeA, siteId: siteA }, { v: 1 }, never, NOW)).rejects.toMatchObject({ code: "invalid" });
  });

  it("stops at the monthly limit, and starts again next month", async () => {
    const insert = env.DB.prepare("INSERT INTO theme_suggestions (id, account_id, mode, created_at) VALUES (?, ?, 'local', ?)");
    await env.DB.batch(Array.from({ length: SUGGEST_MONTHLY_LIMIT }, (_, i) => insert.bind(`sug_${i}`, a.id, NOW.toISOString())));
    await env.DB.prepare("INSERT INTO theme_suggestions (id, account_id, mode, created_at) VALUES ('sug_old', ?, 'local', '2026-11-30T23:59:59.000Z')").bind(a.id).run();
    await expect(suggestTheme(local, who(), { themeId: themeA, siteId: siteA }, outline, never, NOW)).rejects.toMatchObject({ code: "rate_limited" });
    expect((await suggestUsage(env, b.id, NOW)).used).toBe(0); // Counted per account.
    const january = new Date("2027-01-01T00:00:00.000Z");
    await expect(suggestTheme(local, who(), { themeId: themeA, siteId: siteA }, outline, never, january)).resolves.toMatchObject({ used: 1 });
  });
});

describe("plans and the agreement (Dec 13)", () => {
  it("are for paid plans only", async () => {
    const trial = await makeAccount("Trial", "trial");
    await agreeToSuggestions(env, trial.id, `usr_${trial.id}`, NOW);
    const site = (await createSite(env, trial.id, "trial-suggest.example.com", NOW)).id;
    const theme = (await copyTheme(env, trial.id, "builtin-christmas", "Mine", NOW)).id;
    expect(await suggestInfo(local as typeof env, trial.id, NOW)).toMatchObject({ available: true, included: false });
    await expect(suggestTheme(local, { accountId: trial.id, userId: null }, { themeId: theme, siteId: site }, outline, never, NOW)).rejects.toMatchObject({ code: "forbidden" });
    expect((await suggestUsage(env, trial.id, NOW)).used).toBe(0);
  });

  it("need the account's one-time agreement, recorded with who and when", async () => {
    const siteB = (await createSite(env, b.id, "b-suggest.example.com", NOW)).id;
    const themeB = (await copyTheme(env, b.id, "builtin-christmas", "B's", NOW)).id;
    expect(await suggestInfo(local as typeof env, b.id, NOW)).toMatchObject({ agreed: false });
    await expect(suggestTheme(local, { accountId: b.id, userId: null }, { themeId: themeB, siteId: siteB }, outline, never, NOW)).rejects.toMatchObject({ code: "forbidden" });
    await agreeToSuggestions(env, b.id, `usr_${b.id}`, NOW);
    await agreeToSuggestions(env, b.id, "usr_later", new Date("2026-12-11T00:00:00Z"));
    expect(await env.DB.prepare("SELECT suggest_agreed_at, suggest_agreed_by FROM accounts WHERE id = ?").bind(b.id).first()).toEqual({ suggest_agreed_at: NOW.toISOString(), suggest_agreed_by: `usr_${b.id}` });
    await expect(suggestTheme(local, { accountId: b.id, userId: null }, { themeId: themeB, siteId: siteB }, outline, never, NOW)).resolves.toBeTruthy();
  });
});

describe("the holiday", () => {
  it("is picked from the site's coming marked holidays, and any other is dropped", async () => {
    const claude = fake({ ...answer, holiday: { key: "christmas", why: "It is Christmas." } });
    const r = await suggestTheme(claudeEnv, who(), { themeId: themeA, siteId: siteA }, outline, using(claude), NOW);
    expect(claude.mock.calls[0]![1].holidays.map((h) => h.key)).toEqual(["christmas", "new-year", "valentines", "easter"]);
    expect(r.suggestion.holiday).toEqual({ key: "christmas", why: "It is Christmas." });
    // Farmers' Day is not one of this new site's holidays (Dec 13 defaults).
    const other = await suggestTheme(claudeEnv, who(), { themeId: themeA, siteId: siteA }, outline, using(fake({ ...answer, holiday: { key: "ghana-farmers-day", why: "x" } })), NOW);
    expect(other.suggestion.holiday).toBeNull();
  });

  it("is the next one in local mode", async () => {
    const r = await suggestTheme(local, who(), { themeId: themeA, siteId: siteA }, outline, never, NOW);
    expect(r.suggestion.holiday?.key).toBe("christmas");
  });
});

describe("account ownership", () => {
  const notFound = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "not_found" });

  it("refuses another account's theme, site or campaign, and counts nothing", async () => {
    const siteB = (await createSite(env, b.id, "suggest-b.example.com", NOW)).id;
    const themeB = (await copyTheme(env, b.id, "builtin-christmas", "B's", NOW)).id;
    await notFound(suggestTheme(local, who(), { themeId: themeB, siteId: siteA }, outline, never, NOW));
    await notFound(suggestTheme(local, who(), { themeId: themeA, siteId: siteB }, outline, never, NOW));
    await notFound(suggestTheme(local, { accountId: b.id, userId: null }, { campaignId: campaignA }, outline, never, NOW));
    expect((await suggestUsage(env, a.id, NOW)).used).toBe(0);
  });

  it("asks for a copy of a built-in theme first", async () => {
    await expect(suggestTheme(local, who(), { themeId: "builtin-christmas", siteId: siteA }, outline, never, NOW)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("the request to Claude", () => {
  it("names the occasion as data and sends the outline, which holds no page words", () => {
    const prompt = suggestionPrompt(outline, { occasion: "Christmas sale", doc: { banner: { text: "Secret banner words", position: "top", background: "#000000", color: "#ffffff" } }, domain: "x", holidays: [{ key: "christmas", name: "Christmas", day: "2026-12-25" }] });
    expect(prompt).toContain("<occasion>Christmas sale</occasion>");
    expect(prompt).toContain("christmas (Christmas, 2026-12-25)");
    expect(prompt).toContain(JSON.stringify(outline));
    expect(prompt).not.toContain("Secret banner words");
  });

  it("uses a schema structured output accepts: every object closed, every field required, at most 16 union fields", () => {
    let unions = 0;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== "object") return;
      const n = node as Record<string, unknown>;
      if (n.type === "object") {
        expect(n.additionalProperties).toBe(false);
        expect([...(n.required as string[])].sort()).toEqual(Object.keys(n.properties as object).sort());
        for (const v of Object.values(n.properties as Record<string, Record<string, unknown>>)) if (v.anyOf || Array.isArray(v.type)) unions++;
      }
      Object.values(n).forEach(walk);
    };
    walk(SUGGESTION_SCHEMA);
    // The API refuses a schema with more than 16 fields using anyOf or a type list (a 400 before
    // Claude runs). Dec 14: the fuller element styles took it to 17 and every suggestion failed.
    expect(unions).toBeLessThanOrEqual(16);
  });

  const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "retry-after-ms": "0", ...headers } });
  const message = (text: string, stop_reason = "end_turn") => ({
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content: [{ type: "text", text }],
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1200, output_tokens: 400 },
  });
  const config = { mode: "claude" as const, apiKey: "sk-ant-test", model: "claude-opus-5-5" };
  const context = { occasion: "Christmas", doc: {}, domain: "x", holidays: [] };

  it("asks with structured output, a fallback for refusals and medium effort, and reads the answer", async () => {
    const f = vi.fn<typeof fetch>(async () => reply(message(JSON.stringify(answer))));
    const r = await claudeSuggester(config, f)(outline, context);
    expect(r).toEqual({ answer, model: "claude-opus-5-5", inputTokens: 1200, outputTokens: 400 });
    const [, init] = f.mock.calls[0]!;
    const body = JSON.parse(String(init!.body));
    expect(body).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default", output_config: { effort: "medium", format: { type: "json_schema" } } });
    expect(new Headers(init!.headers).get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
  });

  it("explains a refusal, a busy API and a refused key in plain words", async () => {
    await expect(claudeSuggester(config, async () => reply(message("", "refusal")))(outline, context)).rejects.toMatchObject({ message: expect.stringMatching(/different page/) });
    await expect(claudeSuggester(config, async () => reply({ type: "error", error: { type: "rate_limit_error", message: "slow down" } }, 429))(outline, context)).rejects.toMatchObject({
      message: expect.stringMatching(/busy/),
    });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(claudeSuggester(config, async () => reply({ type: "error", error: { type: "authentication_error", message: "bad key" } }, 401))(outline, context)).rejects.toMatchObject({
      message: expect.stringMatching(/not set up correctly/),
    });
    expect(quiet.mock.calls.flat().join(" ")).not.toContain("sk-ant-test");
    quiet.mockRestore();
  });
});

describe("scan replies from the site's tab", () => {
  const tab = {};
  const ORIGINS = ["https://shop.example.com"];
  const event = (data: unknown, origin = ORIGINS[0]!, source: unknown = tab) => ({ data, origin, source });

  it("accept an outline with the session's token", () => {
    expect(readPickReply(event({ type: PICK_MESSAGE.scanned, token: "T", outline }), tab, ORIGINS, "T")).toEqual({ kind: "scanned", outline });
  });

  it("ignore a wrong token, another origin or tab, and anything that is not an outline", () => {
    expect(readPickReply(event({ type: PICK_MESSAGE.scanned, token: "X", outline }), tab, ORIGINS, "T")).toBeNull();
    expect(readPickReply(event({ type: PICK_MESSAGE.scanned, token: "T", outline }, "https://evil.example"), tab, ORIGINS, "T")).toBeNull();
    expect(readPickReply(event({ type: PICK_MESSAGE.scanned, token: "T", outline }, ORIGINS[0], {}), tab, ORIGINS, "T")).toBeNull();
    expect(readPickReply(event({ type: PICK_MESSAGE.scanned, token: "T", outline: { v: 1 } }), tab, ORIGINS, "T")).toBeNull();
  });
});
