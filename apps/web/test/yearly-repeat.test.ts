import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createCampaign, createSite, getCampaign, listCampaigns, publishCampaign, updateCampaign } from "../lib/server";
import { campaignState } from "../lib/server/campaigns";
import { NOW, makeAccount, publishedConfig } from "./helpers";

/** Yearly repeat (added Dec 7). NOW is 2026-12-10T12:00Z. */

let account: { id: string };
let siteId: string;

async function draft(dates: { startsAt: string; endsAt: string; repeat?: "yearly" | null }) {
  const c = await createCampaign(env, account.id, { siteId, themeId: "builtin-christmas" }, NOW);
  return updateCampaign(env, account.id, c.id, dates, NOW);
}

beforeEach(async () => {
  account = await makeAccount("Repeat Agency");
  siteId = (await createSite(env, account.id, "https://repeat.example.com", NOW)).id;
});

describe("yearly campaigns", () => {
  it("save the repeat, publish it and send it to the live config", async () => {
    const c = await draft({ startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", repeat: "yearly" });
    expect(c.repeat).toBe("yearly");
    await publishCampaign(env, account.id, c.id, NOW);
    expect((await publishedConfig(siteId))?.campaigns[0]).toMatchObject({ id: c.id, repeat: "yearly" });
  });

  it("can be published after the first run has passed, and stay in the config", async () => {
    // Valentine's 2026 is over by NOW, but it comes back in February 2027.
    const c = await draft({ startsAt: "2026-02-07T00:00:00Z", endsAt: "2026-02-15T00:00:00Z", repeat: "yearly" });
    const published = await publishCampaign(env, account.id, c.id, NOW);
    expect(published.state).toBe("scheduled");
    expect((await publishedConfig(siteId))?.campaigns.map((x) => x.id)).toEqual([c.id]);
    // The same dates without the repeat are refused, as before.
    const once = await draft({ startsAt: "2026-03-01T00:00:00Z", endsAt: "2026-03-07T00:00:00Z" });
    await expect(publishCampaign(env, account.id, once.id, NOW)).rejects.toMatchObject({ code: "invalid" });
  });

  it("show live during each year's run and scheduled between runs, never ended", () => {
    const S = "2026-02-07T00:00:00.000Z";
    const E = "2026-02-15T00:00:00.000Z";
    expect(campaignState("published", S, E, new Date("2029-02-10T00:00:00Z"), "yearly")).toBe("live");
    expect(campaignState("published", S, E, new Date("2029-02-15T00:00:00Z"), "yearly")).toBe("scheduled");
    expect(campaignState("published", S, E, new Date("2029-02-15T00:00:00Z"), null)).toBe("ended");
  });

  it("refuse a one-off campaign that clashes with a later year's run", async () => {
    const yearly = await draft({ startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", repeat: "yearly" });
    await publishCampaign(env, account.id, yearly.id, NOW);
    const clash = await draft({ startsAt: "2027-12-20T00:00:00Z", endsAt: "2027-12-30T00:00:00Z" });
    await expect(publishCampaign(env, account.id, clash.id, NOW)).rejects.toMatchObject({ code: "conflict" });
    const fine = await draft({ startsAt: "2027-12-27T00:00:00Z", endsAt: "2028-01-02T00:00:00Z" });
    await publishCampaign(env, account.id, fine.id, NOW);
  });

  it("refuse turning on the repeat when a later year would clash", async () => {
    const later = await draft({ startsAt: "2027-12-12T00:00:00Z", endsAt: "2027-12-13T00:00:00Z" });
    await publishCampaign(env, account.id, later.id, NOW);
    const c = await draft({ startsAt: "2026-12-10T00:00:00Z", endsAt: "2026-12-14T00:00:00Z" });
    await publishCampaign(env, account.id, c.id, NOW);
    await expect(updateCampaign(env, account.id, c.id, { repeat: "yearly" }, NOW)).rejects.toMatchObject({ code: "conflict" });
    expect((await getCampaign(env, account.id, c.id, NOW)).repeat).toBeNull();
  });

  it("refuse runs over 183 days and unknown repeat words", async () => {
    const c = await draft({ startsAt: "2026-12-01T00:00:00Z", endsAt: "2027-01-01T00:00:00Z" });
    await expect(updateCampaign(env, account.id, c.id, { startsAt: "2026-05-01T00:00:00Z", repeat: "yearly" }, NOW)).rejects.toMatchObject({
      code: "invalid",
    });
    await expect(updateCampaign(env, account.id, c.id, { repeat: "weekly" as never }, NOW)).rejects.toMatchObject({ code: "invalid" });
  });

  it("can be switched back to running once", async () => {
    const c = await draft({ startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", repeat: "yearly" });
    await publishCampaign(env, account.id, c.id, NOW);
    await updateCampaign(env, account.id, c.id, { repeat: null }, NOW);
    expect((await publishedConfig(siteId))?.campaigns[0]?.repeat).toBeUndefined();
  });

  it("are only reachable by their own account", async () => {
    const c = await draft({ startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", repeat: "yearly" });
    const other = await makeAccount("Someone Else");
    await expect(updateCampaign(env, other.id, c.id, { repeat: null }, NOW)).rejects.toMatchObject({ code: "not_found" });
    await expect(listCampaigns(env, other.id, siteId, NOW)).rejects.toMatchObject({ code: "not_found" });
  });
});
