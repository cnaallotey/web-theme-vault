import { env } from "cloudflare:test";
import { PICK_MESSAGE, previewConfigKey } from "@theme/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { copyTheme, createCampaign, createSite, readPickPlace, siteOrigins, startPick } from "../lib/server";
import { readPickReply } from "../components/pick-messages";
import { NOW, makeAccount } from "./helpers";

/** Click-to-pick sessions (added Dec 7). */

let a: { id: string };
let b: { id: string };
let siteA: string;
let campaignA: string;
let themeA: string;

beforeEach(async () => {
  a = await makeAccount("Pick A");
  b = await makeAccount("Pick B");
  siteA = (await createSite(env, a.id, "pick-a.example.com", NOW)).id;
  campaignA = (await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW)).id;
  themeA = (await copyTheme(env, a.id, "builtin-christmas", "Mine", NOW)).id;
});

const notFound = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "not_found" });

describe("pick sessions", () => {
  it("open a private preview of the campaign's own site", async () => {
    const p = await startPick(env, a.id, { campaignId: campaignA }, NOW);
    expect(p.domain).toBe("pick-a.example.com");
    const stored = JSON.parse((await env.CONFIG_KV.get(previewConfigKey(p.token)))!);
    expect(stored.siteId).toBe(siteA);
  });

  it("open a theme on a site of the same account", async () => {
    expect((await startPick(env, a.id, { themeId: themeA, siteId: siteA }, NOW)).domain).toBe("pick-a.example.com");
  });

  it("refuse another account's campaign, theme or site", async () => {
    const siteB = (await createSite(env, b.id, "pick-b.example.com", NOW)).id;
    await notFound(startPick(env, b.id, { campaignId: campaignA }, NOW));
    await notFound(startPick(env, b.id, { themeId: themeA, siteId: siteB }, NOW));
    await notFound(startPick(env, a.id, { themeId: themeA, siteId: siteB }, NOW));
  });

  it("refuse a place that is not a campaign, or a theme with a site", () => {
    for (const bad of [null, "x", {}, { themeId: "t" }, { siteId: "s" }, { campaignId: 5 }, { campaignId: "x".repeat(65) }]) {
      expect(() => readPickPlace(bad), JSON.stringify(bad)).toThrow(expect.objectContaining({ code: "invalid" }));
    }
    expect(readPickPlace({ campaignId: "c1", extra: 1 })).toEqual({ campaignId: "c1" });
  });

  it("accept picks only from the site's own https origins", () => {
    expect(siteOrigins("shop.example.com")).toEqual(["https://shop.example.com", "https://www.shop.example.com"]);
    expect(siteOrigins("www.shop.example.com")).toEqual(["https://shop.example.com", "https://www.shop.example.com"]);
    expect(siteOrigins("localhost", "http://localhost:8788")).toEqual(["http://localhost:8788"]);
  });
});

describe("messages from the picking tab", () => {
  const tab = {};
  const origins = ["https://shop.example.com", "https://www.shop.example.com"];
  const TOKEN = "T".repeat(32);
  const msg = (data: unknown, origin = origins[1]!, source: unknown = tab) => readPickReply({ source, origin, data }, tab, origins, TOKEN);

  it("answer a ready tab on the site's own origin", () => {
    expect(msg({ type: PICK_MESSAGE.ready })).toEqual({ kind: "ready", origin: origins[1] });
  });

  it("take a pick with the token and a name a theme accepts", () => {
    expect(msg({ type: PICK_MESSAGE.picked, token: TOKEN, selector: ".add-to-cart" })).toEqual({ kind: "picked", selector: ".add-to-cart" });
  });

  it("ignore other windows, other origins, wrong tokens and unsafe names", () => {
    const pick = { type: PICK_MESSAGE.picked, token: TOKEN, selector: ".x" };
    expect(msg(pick, "https://evil.example.net")).toBeNull();
    expect(msg(pick, "http://shop.example.com")).toBeNull();
    expect(msg(pick, origins[0], {})).toBeNull();
    expect(msg({ ...pick, token: "U".repeat(32) })).toBeNull();
    for (const selector of ["body *", "div", "#a .b", ".a,.b", 5]) expect(msg({ ...pick, selector })).toBeNull();
    expect(msg("ready")).toBeNull();
    expect(msg(null)).toBeNull();
  });
});
