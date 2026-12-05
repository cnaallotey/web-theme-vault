import { env } from "cloudflare:test";
import { previewConfigKey, SAMPLE_SITE_ID, type SiteConfig } from "@theme/shared";
import { beforeEach, describe, expect, it } from "vitest";
import {
  copyTheme,
  createCampaign,
  createCampaignPreview,
  createSite,
  createThemePreview,
  getTheme,
  listThemes,
  updateCampaign,
  updateExcludePaths,
  updateTheme,
} from "../lib/server";
import { NOW, makeAccount, publishedConfig } from "./helpers";

let a: { id: string };
let b: { id: string };
let siteA: string;

beforeEach(async () => {
  a = await makeAccount("A");
  b = await makeAccount("B");
  siteA = (await createSite(env, a.id, "a.example.com", NOW)).id;
});

const expectNotFound = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "not_found" });
const readPreview = async (token: string) => JSON.parse((await env.CONFIG_KV.get(previewConfigKey(token)))!) as SiteConfig;

describe("theme builder", () => {
  it("copies a built-in theme into a private theme the account can edit", async () => {
    const mine = await copyTheme(env, a.id, "builtin-christmas", "Our Christmas", NOW);
    expect(mine).toMatchObject({ name: "Our Christmas", visibility: "private", own: true });
    const doc = structuredClone(mine.document);
    doc.accent = "#0055ff";
    const saved = await updateTheme(env, a.id, mine.id, { name: "Blue Christmas", document: doc }, NOW);
    expect(saved.document.accent).toBe("#0055ff");
    expect(saved.name).toBe("Blue Christmas");
    // The built-in theme is unchanged.
    expect((await getTheme(env, a.id, "builtin-christmas")).document.accent).toBe("#c62828");
  });

  it("refuses to change built-in themes", async () => {
    await expect(updateTheme(env, a.id, "builtin-christmas", { name: "Mine now" }, NOW)).rejects.toMatchObject({ code: "invalid" });
  });

  it("refuses unsafe theme documents", async () => {
    const mine = await copyTheme(env, a.id, "builtin-christmas", "Mine", NOW);
    const bad = structuredClone(mine.document) as any;
    bad.banner.link.url = "javascript:alert(1)";
    await expect(updateTheme(env, a.id, mine.id, { document: bad }, NOW)).rejects.toMatchObject({ code: "invalid" });
    await expect(copyTheme(env, a.id, "builtin-christmas", "", NOW)).rejects.toMatchObject({ code: "invalid" });
  });

  it("keeps each account's themes private", async () => {
    const mine = await copyTheme(env, a.id, "builtin-christmas", "Mine", NOW);
    await expectNotFound(getTheme(env, b.id, mine.id));
    await expectNotFound(updateTheme(env, b.id, mine.id, { name: "Stolen" }, NOW));
    await expectNotFound(copyTheme(env, b.id, mine.id, "Copy", NOW));
    expect((await listThemes(env, b.id)).some((t) => t.id === mine.id)).toBe(false);
  });
});

describe("preview links", () => {
  it("shows a draft campaign on its site for 24 hours, whatever its dates", async () => {
    const c = await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW);
    const p = await createCampaignPreview(env, a.id, c.id, NOW);
    expect(p.token).toMatch(/^[A-Za-z0-9]{32}$/);
    const config = await readPreview(p.token);
    expect(config.siteId).toBe(siteA);
    expect(config.campaigns[0]!.id).toMatch(/^preview-/);
    expect(Date.parse(config.campaigns[0]!.startsAt)).toBeLessThan(NOW.getTime());
    expect(config.campaigns[0]!.endsAt).toBe(new Date(NOW.getTime() + 86400000).toISOString());
    expect(config.campaigns[0]!.theme).toEqual(c.settings);
    // The live config is untouched: visitors never see a draft.
    expect((await publishedConfig(siteA))?.campaigns).toEqual([]);
  });

  it("previews a theme on the sample page or on the account's own site", async () => {
    const sample = await readPreview((await createThemePreview(env, a.id, "builtin-christmas", null, NOW)).token);
    expect(sample.siteId).toBe(SAMPLE_SITE_ID);
    const onSite = await readPreview((await createThemePreview(env, a.id, "builtin-christmas", siteA, NOW)).token);
    expect(onSite.siteId).toBe(siteA);
  });

  it("refuses previews of another account's campaign, theme or site", async () => {
    const c = await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW);
    const t = await copyTheme(env, a.id, "builtin-christmas", "A's", NOW);
    await expectNotFound(createCampaignPreview(env, b.id, c.id, NOW));
    await expectNotFound(createThemePreview(env, b.id, t.id, null, NOW));
    await expectNotFound(createThemePreview(env, b.id, "builtin-christmas", siteA, NOW));
  });

  it("refuses a campaign whose saved settings are no longer valid", async () => {
    const c = await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW);
    await env.DB.prepare("UPDATE campaigns SET settings = ? WHERE id = ?").bind(JSON.stringify({ accent: "red" }), c.id).run();
    await expect(createCampaignPreview(env, a.id, c.id, NOW)).rejects.toMatchObject({ code: "invalid" });
    // Saving the same bad settings through the normal path is refused too.
    await expect(updateCampaign(env, a.id, c.id, { settings: { accent: "red" } }, NOW)).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("exclude paths", () => {
  it("are cleaned, saved and published", async () => {
    const site = await updateExcludePaths(env, a.id, siteA, [" /account ", "/account", "", "/pay/"], NOW);
    expect(site.excludePaths).toEqual(["/account", "/pay/"]);
    expect((await publishedConfig(siteA))?.excludePaths).toEqual(["/account", "/pay/"]);
  });

  it("reject anything that is not a path", async () => {
    for (const bad of [["account"], ["/a b"], ["/<x>"], Array.from({ length: 21 }, (_, i) => `/p${i}`)]) {
      await expect(updateExcludePaths(env, a.id, siteA, bad, NOW)).rejects.toMatchObject({ code: "invalid" });
    }
  });

  it("belong to the site's account only", async () => {
    await expectNotFound(updateExcludePaths(env, b.id, siteA, ["/x"], NOW));
  });
});
