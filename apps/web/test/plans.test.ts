import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import {
  brandOf,
  createCampaign,
  createClient,
  createSite,
  inviteTeammate,
  PLANS,
  publishCampaign,
  saveBrandSettings,
  setThemesShowing,
  updateCampaign,
} from "../lib/server";
import type { Mailer } from "../lib/server/mailer";
import { NOW, makeAccount, publishedConfig } from "./helpers";

/** Plans (Dec 13): limits per plan, paid-only white label, and themes that stop when no plan is in force. */

const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const mailer: Mailer = {
  sendSignInLink: async () => {},
  sendClientLink: async () => {},
  sendTeamInvite: async () => {},
  sendAlert: async () => {},
};

describe("plan limits", () => {
  it("allow 3 clients on the trial and Shop, and 200 on Agency", async () => {
    expect([PLANS.trial.clients, PLANS.shop.clients, PLANS.agency.clients]).toEqual([3, 3, 200]);
    const a = await makeAccount("Trial clients", "trial");
    for (const n of ["One", "Two", "Three"]) await createClient(env, a.id, n, NOW);
    await expect(createClient(env, a.id, "Four", NOW)).rejects.toMatchObject({ code: "forbidden", message: expect.stringContaining("Choose a plan") });
  });

  it("allow 2 people on a trial team, counting the owner and open invitations", async () => {
    const a = await makeAccount("Trial team", "trial");
    const by = { accountId: a.id, email: a.email, accountName: a.name };
    await inviteTeammate(env, mailer, by, "first@example.com", "editor", "http://localhost:5173", NOW);
    await refused(inviteTeammate(env, mailer, by, "second@example.com", "editor", "http://localhost:5173", NOW), "forbidden");
  });
});

describe("white label", () => {
  const brand = { name: "Fern Studio", colour: "#1f8a5b", contact: "hello@fern.example", hidePlatform: "1" };

  it("is for paid plans: the trial cannot save it", async () => {
    const a = await makeAccount("Trial brand", "trial");
    await refused(saveBrandSettings(env, a.id, brand), "forbidden");
  });

  it("stops showing to clients when the account is back on the trial, and the settings are kept", async () => {
    const a = await makeAccount("Paid brand", "shop");
    await saveBrandSettings(env, a.id, brand);
    expect(await brandOf(env, a.id)).toMatchObject({ name: "Fern Studio", colour: "#1f8a5b", hidePlatform: true });
    await env.DB.prepare("UPDATE accounts SET plan = 'trial' WHERE id = ?").bind(a.id).run();
    expect(await brandOf(env, a.id)).toEqual({ name: "Paid brand", logo: null, colour: null, contact: null, hidePlatform: false });
    await env.DB.prepare("UPDATE accounts SET plan = 'agency' WHERE id = ?").bind(a.id).run();
    expect((await brandOf(env, a.id)).name).toBe("Fern Studio");
  });
});

describe("themes when no plan is in force", () => {
  it("leave the site working with an empty config, and come back from D1 when a plan starts", async () => {
    const a = await makeAccount("Lapsed");
    const site = await createSite(env, a.id, "lapsed.example.com", NOW);
    const c = await createCampaign(env, a.id, { siteId: site.id, themeId: "builtin-christmas" }, NOW);
    await updateCampaign(env, a.id, c.id, { startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" }, NOW);
    await publishCampaign(env, a.id, c.id, NOW);
    expect((await publishedConfig(site.id))!.campaigns).toHaveLength(1);

    expect(await setThemesShowing(env, a.id, false, NOW)).toBe(true);
    expect(await publishedConfig(site.id)).toMatchObject({ siteId: site.id, campaigns: [] });
    expect(await setThemesShowing(env, a.id, false, NOW)).toBe(false); // Already off: nothing rewritten.
    // Publishing meanwhile saves the campaign but shows nothing.
    await publishCampaign(env, a.id, c.id, NOW).catch(() => {});
    expect((await publishedConfig(site.id))!.campaigns).toEqual([]);

    await setThemesShowing(env, a.id, true, NOW);
    expect((await publishedConfig(site.id))!.campaigns.map((x) => x.id)).toEqual([c.id]);
  });
});
