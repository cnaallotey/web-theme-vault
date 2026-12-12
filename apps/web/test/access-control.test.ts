import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createCampaign,
  createSite,
  getCampaign,
  getSite,
  getTheme,
  listCampaigns,
  listSites,
  listThemes,
  publishCampaign,
  switchOffCampaign,
  updateCampaign,
} from "../lib/server";
import { NOW, makeAccount, publishedConfig } from "./helpers";

const DATES = { startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" };

let a: { id: string };
let b: { id: string };
let siteA: string;
let campaignA: string;

beforeEach(async () => {
  a = await makeAccount("Agency A");
  b = await makeAccount("Agency B");
  siteA = (await createSite(env, a.id, "shop-a.example.com", NOW)).id;
  campaignA = (await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW)).id;
  await updateCampaign(env, a.id, campaignA, DATES, NOW);
  await publishCampaign(env, a.id, campaignA, NOW);
});

const expectNotFound = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "not_found" });

describe("account ownership", () => {
  it("lists only the account's own sites", async () => {
    await createSite(env, b.id, "shop-b.example.com", NOW);
    expect((await listSites(env, a.id)).map((s) => s.domain)).toEqual(["shop-a.example.com"]);
    expect((await listSites(env, b.id)).map((s) => s.domain)).toEqual(["shop-b.example.com"]);
  });

  it("hides another account's site as not found", async () => {
    await expectNotFound(getSite(env, b.id, siteA));
    await expectNotFound(listCampaigns(env, b.id, siteA, NOW));
  });

  it("hides another account's campaign as not found", async () => {
    await expectNotFound(getCampaign(env, b.id, campaignA, NOW));
  });

  it("refuses every change to another account's data and leaves it untouched", async () => {
    const before = await env.DB.prepare("SELECT * FROM campaigns WHERE id = ?").bind(campaignA).first();
    const kvBefore = await publishedConfig(siteA);

    await expectNotFound(createCampaign(env, b.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW));
    await expectNotFound(updateCampaign(env, b.id, campaignA, { settings: { accent: "#000000" } }, NOW));
    await expectNotFound(updateCampaign(env, b.id, campaignA, { endsAt: "2026-12-11T00:00:00Z" }, NOW));
    await expectNotFound(switchOffCampaign(env, b.id, campaignA, NOW));
    await expectNotFound(publishCampaign(env, b.id, campaignA, NOW));

    expect(await env.DB.prepare("SELECT * FROM campaigns WHERE id = ?").bind(campaignA).first()).toEqual(before);
    expect(await publishedConfig(siteA)).toEqual(kvBefore);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM campaigns WHERE site_id = ?").bind(siteA).first<{ n: number }>();
    expect(count?.n).toBe(1);
  });

  it("lets accounts use built-in themes but never another account's private theme", async () => {
    await env.DB.prepare(
      "INSERT INTO themes (id, account_id, name, visibility, default_settings, created_at, updated_at) VALUES (?, ?, ?, 'private', ?, ?, ?)",
    )
      .bind("thm_privateA", a.id, "A's theme", JSON.stringify({ accent: "#123456" }), NOW.toISOString(), NOW.toISOString())
      .run();

    const builtins = [
      "builtin-black-friday",
      "builtin-christmas",
      "builtin-easter",
      "builtin-eid",
      "builtin-fathers-day",
      "builtin-ghana-farmers-day",
      "builtin-ghana-founders-day",
      "builtin-ghana-independence",
      "builtin-halloween",
      "builtin-mothers-day",
      "builtin-new-year",
      "builtin-valentines",
    ];
    expect((await listThemes(env, a.id)).map((t) => t.id)).toEqual([...builtins, "thm_privateA"]);
    expect((await listThemes(env, b.id)).map((t) => t.id)).toEqual(builtins);
    await expectNotFound(getTheme(env, b.id, "thm_privateA"));

    const siteB = (await createSite(env, b.id, "shop-b.example.com", NOW)).id;
    await expectNotFound(createCampaign(env, b.id, { siteId: siteB, themeId: "thm_privateA" }, NOW));
    const own = await createCampaign(env, a.id, { siteId: siteA, themeId: "thm_privateA" }, NOW);
    expect(own.settings).toEqual({ accent: "#123456" });
  });

  it("allows two accounts to add the same domain without seeing each other", async () => {
    const other = await createSite(env, b.id, "shop-a.example.com", NOW);
    expect(other.id).not.toBe(siteA);
    expect(await listSites(env, b.id)).toHaveLength(1);
  });
});
