import { env } from "cloudflare:test";
import { siteConfigKey } from "@theme/shared";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createCampaign,
  createSite,
  getCampaign,
  publishCampaign,
  switchOffCampaign,
  updateCampaign,
} from "../lib/server";
import { campaignState } from "../lib/server/campaigns";
import { rebuildAllSiteConfigs } from "../lib/server/site-config";
import { NOW, makeAccount, publishedConfig } from "./helpers";

const DATES = { startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" };
let account: { id: string; name: string; email: string };
let siteId: string;

async function draft(dates: { startsAt?: string; endsAt?: string } = DATES) {
  const c = await createCampaign(env, account.id, { siteId, themeId: "builtin-christmas" }, NOW);
  return dates.startsAt ? updateCampaign(env, account.id, c.id, dates, NOW) : c;
}

beforeEach(async () => {
  account = await makeAccount("Secret Agency Name");
  siteId = (await createSite(env, account.id, "https://Shop.Example.com/some/path", NOW)).id;
});

describe("sites", () => {
  it("stores a clean domain and publishes an empty config straight away", async () => {
    const config = await publishedConfig(siteId);
    expect(config).toEqual({ v: 1, siteId, campaigns: [] });
    const row = await env.DB.prepare("SELECT domain FROM sites WHERE id = ?").bind(siteId).first<{ domain: string }>();
    expect(row?.domain).toBe("shop.example.com");
  });

  it("rejects bad or duplicate domains", async () => {
    for (const bad of ["", "not a domain", "javascript:alert(1)", "192.168.0.1", "-bad-.com", "shop"]) {
      await expect(createSite(env, account.id, bad, NOW), bad).rejects.toMatchObject({ code: "invalid" });
    }
    await expect(createSite(env, account.id, "shop.example.com", NOW)).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("publishing", () => {
  it("starts a draft from the theme, not yet on the site", async () => {
    const c = await draft({});
    expect(c.state).toBe("draft");
    expect(c.settings.banner?.text).toBe("Merry Christmas! Our holiday sale is on.");
    expect((await publishedConfig(siteId))?.campaigns).toEqual([]);
  });

  it("needs dates before publishing", async () => {
    const c = await draft({});
    await expect(publishCampaign(env, account.id, c.id, NOW)).rejects.toMatchObject({
      code: "invalid",
      details: ["Set a start and end date before publishing"],
    });
  });

  it("accepts only UTC dates, with the end after the start", async () => {
    const c = await draft({});
    for (const bad of [
      { startsAt: "2026-12-01" },
      { startsAt: "2026-12-01T00:00:00+02:00" },
      { startsAt: "2026-12-10T00:00:00Z", endsAt: "2026-12-09T00:00:00Z" },
      { startsAt: "2026-12-10T00:00:00Z", endsAt: "2026-12-10T00:00:00Z" },
    ]) {
      await expect(updateCampaign(env, account.id, c.id, bad, NOW), JSON.stringify(bad)).rejects.toMatchObject({ code: "invalid" });
    }
    const ok = await updateCampaign(env, account.id, c.id, { startsAt: "2026-12-01T00:00Z", endsAt: "2026-12-27T00:00:00.000Z" }, NOW);
    expect([ok.startsAt, ok.endsAt]).toEqual(["2026-12-01T00:00:00.000Z", "2026-12-27T00:00:00.000Z"]);
  });

  it("writes the campaign to KV under site:{siteId}", async () => {
    const c = await draft();
    const live = await publishCampaign(env, account.id, c.id, NOW);
    expect(live.state).toBe("live");
    const config = await publishedConfig(siteId);
    expect(config?.campaigns).toHaveLength(1);
    expect(config?.campaigns[0]).toMatchObject({ id: c.id, startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-27T00:00:00.000Z" });
    expect(config?.campaigns[0]?.theme).toEqual(c.settings);
  });

  it("puts no account or user data in the published config", async () => {
    const c = await draft();
    await publishCampaign(env, account.id, c.id, NOW);
    const raw = (await env.CONFIG_KV.get(siteConfigKey(siteId)))!;
    for (const secret of [account.id, account.name, account.email, "builtin-christmas", "shop.example.com", "usr_"]) {
      expect(raw, secret).not.toContain(secret);
    }
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["campaigns", "siteId", "v"]);
  });

  it("can publish again safely, for example after a failed KV write", async () => {
    const c = await draft();
    await publishCampaign(env, account.id, c.id, NOW);
    await publishCampaign(env, account.id, c.id, NOW);
    expect((await publishedConfig(siteId))?.campaigns).toHaveLength(1);
  });

  it("reports a failed KV write but keeps the D1 change, and a retry fixes it", async () => {
    const c = await draft();
    const brokenKv = { ...env, CONFIG_KV: { put: () => Promise.reject(new Error("KV down")) } as unknown as KVNamespace };
    await expect(publishCampaign(brokenKv, account.id, c.id, NOW)).rejects.toMatchObject({ code: "unavailable" });
    expect((await getCampaign(env, account.id, c.id, NOW)).status).toBe("published");
    expect((await publishedConfig(siteId))?.campaigns).toHaveLength(0);
    await publishCampaign(env, account.id, c.id, NOW);
    expect((await publishedConfig(siteId))?.campaigns).toHaveLength(1);
  });

  it("refuses overlapping campaigns on one site but allows back-to-back ones", async () => {
    const first = await draft();
    await publishCampaign(env, account.id, first.id, NOW);

    const overlapping = await draft({ startsAt: "2026-12-26T00:00:00Z", endsAt: "2027-01-02T00:00:00Z" });
    await expect(publishCampaign(env, account.id, overlapping.id, NOW)).rejects.toMatchObject({ code: "conflict" });

    const next = await draft({ startsAt: "2026-12-27T00:00:00Z", endsAt: "2027-01-02T00:00:00Z" });
    await publishCampaign(env, account.id, next.id, NOW);
    expect((await publishedConfig(siteId))?.campaigns.map((c) => c.id)).toEqual([first.id, next.id]);

    // Moving a published campaign onto another one is refused too.
    await expect(updateCampaign(env, account.id, next.id, { startsAt: "2026-12-20T00:00:00Z" }, NOW)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("refuses to publish a campaign that has already ended", async () => {
    const c = await draft({ startsAt: "2026-11-01T00:00:00Z", endsAt: "2026-11-02T00:00:00Z" });
    await expect(publishCampaign(env, account.id, c.id, NOW)).rejects.toMatchObject({ code: "invalid" });
  });

  it("sends edits to a published campaign live, and rejects unsafe ones without touching KV", async () => {
    const c = await draft();
    await publishCampaign(env, account.id, c.id, NOW);
    const settings = structuredClone(c.settings);
    settings.banner!.text = "Last orders for Christmas!";
    await updateCampaign(env, account.id, c.id, { settings }, NOW);
    expect((await publishedConfig(siteId))?.campaigns[0]?.theme.banner?.text).toBe("Last orders for Christmas!");

    const before = await publishedConfig(siteId);
    const bad = structuredClone(settings) as any;
    bad.banner.link.url = "javascript:alert(1)";
    await expect(updateCampaign(env, account.id, c.id, { settings: bad }, NOW)).rejects.toMatchObject({ code: "invalid" });
    bad.banner.link.url = "https://example.com";
    bad.elements[0].style.background = "red;}body{display:none";
    await expect(updateCampaign(env, account.id, c.id, { settings: bad }, NOW)).rejects.toMatchObject({ code: "invalid" });
    expect(await publishedConfig(siteId)).toEqual(before);
  });
});

describe("off switch", () => {
  it("removes the campaign from KV at once and keeps it in D1", async () => {
    const c = await draft();
    await publishCampaign(env, account.id, c.id, NOW);
    const off = await switchOffCampaign(env, account.id, c.id, NOW);
    expect(off.state).toBe("off");
    expect((await publishedConfig(siteId))?.campaigns).toEqual([]);
    expect((await getCampaign(env, account.id, c.id, NOW)).settings).toEqual(c.settings);
  });

  it("can be switched back on", async () => {
    const c = await draft();
    await publishCampaign(env, account.id, c.id, NOW);
    await switchOffCampaign(env, account.id, c.id, NOW);
    await publishCampaign(env, account.id, c.id, NOW);
    expect((await publishedConfig(siteId))?.campaigns).toHaveLength(1);
  });

  it("does not apply to drafts", async () => {
    const c = await draft();
    await expect(switchOffCampaign(env, account.id, c.id, NOW)).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("KV is a rebuildable copy of D1", () => {
  it("rebuilds every site's config from D1", async () => {
    const c = await draft();
    await publishCampaign(env, account.id, c.id, NOW);
    const expected = await publishedConfig(siteId);
    await env.CONFIG_KV.delete(siteConfigKey(siteId));
    const done = await rebuildAllSiteConfigs(env, NOW);
    expect(done).toContainEqual({ siteId, campaigns: 1 });
    expect(await publishedConfig(siteId)).toEqual(expected);
  });

  it("drops campaigns that have ended", async () => {
    const c = await draft();
    await publishCampaign(env, account.id, c.id, NOW);
    await rebuildAllSiteConfigs(env, new Date("2026-12-27T00:00:00Z"));
    expect((await publishedConfig(siteId))?.campaigns).toEqual([]);
  });
});

describe("campaign state", () => {
  const S = "2026-12-01T00:00:00.000Z";
  const E = "2026-12-27T00:00:00.000Z";
  it("is worked out from status and UTC dates", () => {
    expect(campaignState("draft", S, E, NOW)).toBe("draft");
    expect(campaignState("off", S, E, NOW)).toBe("off");
    expect(campaignState("published", S, E, new Date("2026-11-30T23:59:59.999Z"))).toBe("scheduled");
    expect(campaignState("published", S, E, new Date(S))).toBe("live");
    expect(campaignState("published", S, E, new Date("2026-12-26T23:59:59.999Z"))).toBe("live");
    expect(campaignState("published", S, E, new Date(E))).toBe("ended");
  });
});
