import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  approvalStatusOf,
  createCampaign,
  createSite,
  getCampaign,
  getPlanner,
  nudgeTime,
  publishCampaign,
  sendNudges,
  setAlertPrefs,
  setSiteHolidays,
  startHolidayCampaign,
  startHolidayGroup,
  updateCampaign,
} from "../lib/server";
import { refreshHolidayRuns } from "../lib/server/site-config";
import type { Mail, Mailer } from "../lib/server/mailer";
import { NOW, makeAccount, publishedConfig } from "./helpers";

/** Moving holidays and the holiday planner (added Dec 12). NOW is 10 Dec 2026, 12:00 UTC. */

const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const APP = "http://localhost:5173";
let sent: { to: string; mail: Mail }[];
const mailer: Mailer = {
  sendSignInLink: async () => {
    throw new Error("unexpected");
  },
  sendClientLink: async () => {
    throw new Error("unexpected");
  },
  sendTeamInvite: async () => {
    throw new Error("unexpected");
  },
  sendAlert: async (to, mail) => void sent.push({ to, mail }),
};

let a: { id: string; name: string; email: string };
let b: { id: string; name: string; email: string };
let n = 0;
const site = async (accountId: string) => (await createSite(env, accountId, `shop${++n}-${Math.random().toString(36).slice(2, 6)}.example.com`, NOW)).id;
const userIdOf = async (email: string) => (await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first<{ id: string }>())!.id;

// Easter 2027 is 28 March.
const EASTER = { startsAt: "2027-03-25T18:00:00.000Z", endsAt: "2027-03-30T06:00:00.000Z", repeat: "yearly" as const, holiday: "easter" };

beforeEach(async () => {
  sent = [];
  a = await makeAccount("Fern & Co");
  b = await makeAccount("Other Agency");
});

describe("campaigns that follow a moving holiday", () => {
  it("save, publish, and put only the current or next run in the site's config", async () => {
    const siteId = await site(a.id);
    const c = await createCampaign(env, a.id, { siteId, themeId: "builtin-easter" }, NOW);
    const saved = await updateCampaign(env, a.id, c.id, EASTER, NOW);
    expect(saved).toMatchObject({ repeat: "yearly", holiday: "easter" });
    await publishCampaign(env, a.id, c.id, NOW);
    expect((await publishedConfig(siteId))?.campaigns).toMatchObject([{ id: c.id, startsAt: EASTER.startsAt, endsAt: EASTER.endsAt }]);
    expect((await publishedConfig(siteId))?.campaigns[0]).not.toHaveProperty("repeat");

    // After the 2027 run, the timed job writes 2028's (Easter 16 April) once.
    const after = new Date("2027-04-02T00:00:00Z");
    expect(await refreshHolidayRuns(env, after)).toBeGreaterThanOrEqual(1);
    expect((await publishedConfig(siteId))?.campaigns).toMatchObject([{ startsAt: "2028-04-13T18:00:00.000Z", endsAt: "2028-04-18T06:00:00.000Z" }]);
    const again = await refreshHolidayRuns(env, after);
    const { n: rows } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM holiday_runs_written WHERE campaign_id = ?").bind(c.id).first<{ n: number }>())!;
    expect(rows).toBe(1);
    expect(again).toBe(0);
    expect((await getCampaign(env, a.id, c.id, after)).state).toBe("scheduled");
  });

  it("refuse unknown or fixed holidays and dates far from the holiday; running once forgets the holiday", async () => {
    const c = await createCampaign(env, a.id, { siteId: await site(a.id), themeId: "builtin-easter" }, NOW);
    await refused(updateCampaign(env, a.id, c.id, { ...EASTER, holiday: "diwali" }, NOW), "invalid");
    await refused(updateCampaign(env, a.id, c.id, { ...EASTER, holiday: "christmas" }, NOW), "invalid");
    await refused(updateCampaign(env, a.id, c.id, { ...EASTER, startsAt: "2027-07-01T00:00:00Z", endsAt: "2027-07-05T00:00:00Z" }, NOW), "invalid");
    await updateCampaign(env, a.id, c.id, EASTER, NOW);
    expect((await updateCampaign(env, a.id, c.id, { repeat: null }, NOW)).holiday).toBeNull();
  });

  it("clash with a published campaign in a later year where their runs meet", async () => {
    const siteId = await site(a.id);
    const april = await createCampaign(env, a.id, { siteId, themeId: "builtin-christmas" }, NOW);
    await updateCampaign(env, a.id, april.id, { startsAt: "2027-04-01T00:00:00Z", endsAt: "2027-04-05T00:00:00Z", repeat: "yearly" }, NOW);
    await publishCampaign(env, a.id, april.id, NOW);
    const easter = await createCampaign(env, a.id, { siteId, themeId: "builtin-easter" }, NOW);
    await updateCampaign(env, a.id, easter.id, EASTER, NOW);
    // Easter 2029 runs 29 March to 3 April, over 1 to 5 April.
    await refused(publishCampaign(env, a.id, easter.id, NOW), "conflict");
  });

  it("count the holiday in what an approval covers, only when one is set", async () => {
    const c = await createCampaign(env, a.id, { siteId: await site(a.id), themeId: "builtin-easter" }, NOW);
    await updateCampaign(env, a.id, c.id, { ...EASTER, holiday: null }, NOW);
    const yearly = (await approvalStatusOf(env, c.id, NOW)).version;
    await updateCampaign(env, a.id, c.id, EASTER, NOW);
    expect((await approvalStatusOf(env, c.id, NOW)).version).not.toBe(yearly);
  });
});

describe("the planner", () => {
  it("lists coming holidays with what each site has: published, draft or nothing", async () => {
    const s1 = await site(a.id);
    const s2 = await site(a.id);
    const s3 = await site(a.id);
    const live = await createCampaign(env, a.id, { siteId: s1, themeId: "builtin-christmas" }, NOW);
    await updateCampaign(env, a.id, live.id, { startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" }, NOW);
    await publishCampaign(env, a.id, live.id, NOW);
    const draft = await createCampaign(env, a.id, { siteId: s2, themeId: "builtin-christmas" }, NOW);
    await updateCampaign(env, a.id, draft.id, { startsAt: "2026-12-20T00:00:00Z", endsAt: "2026-12-26T00:00:00Z" }, NOW);

    const plan = await getPlanner(env, a.id, NOW);
    const xmas = plan.find((e) => e.key === "christmas")!;
    expect(new Date(xmas.day).toISOString()).toBe("2026-12-25T00:00:00.000Z");
    expect(Object.fromEntries(xmas.sites.map((s) => [s.siteId, s.coverage?.state ?? null]))).toEqual({ [s1]: "live", [s2]: "draft", [s3]: null });
    expect(xmas.missing).toBe(1);
    // Soonest first; Halloween has passed, so next year's is listed.
    expect(plan.map((e) => e.day)).toEqual([...plan.map((e) => e.day)].sort((x, y) => x - y));
    expect(new Date(plan.find((e) => e.key === "halloween")!.day).toISOString()).toBe("2027-10-31T00:00:00.000Z");
    // New sites start with the holidays most sites mark (Dec 13): no Ghana holidays, Eids or Mothering Sunday until turned on.
    expect(plan.find((e) => e.key === "ghana-farmers-day")).toBeUndefined();
    expect(plan.find((e) => e.key === "mothering-sunday")).toBeUndefined();
    expect(plan.find((e) => e.key === "mothers-day")).toBeDefined();
  });

  it("shows only the holidays a site plans for, and only the account's own sites", async () => {
    const siteId = await site(a.id);
    await setSiteHolidays(env, a.id, siteId, ["easter", "christmas"]);
    expect(new Set((await getPlanner(env, a.id, NOW, { siteId })).map((e) => e.key))).toEqual(new Set(["easter", "christmas"]));
    await refused(setSiteHolidays(env, a.id, siteId, ["easter", "<script>"]), "invalid");
    await refused(setSiteHolidays(env, b.id, siteId, ["easter"]), "not_found");
    await refused(getPlanner(env, b.id, NOW, { siteId }), "not_found");
    expect((await getPlanner(env, b.id, NOW)).flatMap((e) => e.sites.map((s) => s.siteId))).not.toContain(siteId);
  });

  it("starts a draft with the holiday's theme and suggested dates, on a real day of that holiday", async () => {
    const siteId = await site(a.id);
    const c = await startHolidayCampaign(env, a.id, siteId, "christmas", "2026-12-25", NOW);
    expect(c).toMatchObject({ status: "draft", themeId: "builtin-christmas", startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-27T00:00:00.000Z" });
    await refused(startHolidayCampaign(env, a.id, siteId, "christmas", "2026-12-24", NOW), "invalid");
    await refused(startHolidayCampaign(env, a.id, siteId, "christmas", "2025-12-25", NOW), "invalid");
    await refused(startHolidayCampaign(env, a.id, siteId, "diwali", "2026-11-08", NOW), "invalid");
    await refused(startHolidayCampaign(env, b.id, siteId, "christmas", "2026-12-25", NOW), "not_found");
  });

  it("starts drafts on several sites as a group", async () => {
    const g = await startHolidayGroup(env, a.id, a.email, "black-friday", "2027-11-26", [await site(a.id), await site(a.id)], NOW);
    expect(g.name).toBe("Black Friday 2027");
    const c = await getCampaign(env, a.id, g.campaignIds[0]!, NOW);
    expect(c).toMatchObject({ themeId: "builtin-black-friday", startsAt: "2027-11-22T00:00:00.000Z", endsAt: "2027-11-30T00:00:00.000Z" });
  });
});

describe("holiday nudges", () => {
  // 12 Dec, 08:00 UTC: Christmas is 13 days away.
  const at8 = new Date("2026-12-12T08:00:00Z");

  it("go out once a day at 08:00 UTC", () => {
    expect(nudgeTime(at8)).toBe(true);
    expect(nudgeTime(new Date("2026-12-12T08:15:00Z"))).toBe(false);
    expect(nudgeTime(new Date("2026-12-12T09:00:00Z"))).toBe(false);
  });

  it("email the team once about a near holiday with sites that have nothing planned", async () => {
    const s1 = await site(a.id);
    const s2 = await site(a.id);
    await startHolidayCampaign(env, a.id, s1, "christmas", "2026-12-25", NOW);
    await sendNudges(env, mailer, APP, at8);
    const mine = sent.filter((m) => m.to === a.email);
    expect(mine).toHaveLength(1);
    const domain2 = (await env.DB.prepare("SELECT domain FROM sites WHERE id = ?").bind(s2).first<{ domain: string }>())!.domain;
    expect(mine[0]!.mail.subject).toBe("Christmas is in 13 days: 1 site has nothing planned");
    expect(mine[0]!.mail.text).toContain(domain2);
    expect(mine[0]!.mail.text).toContain(`${APP}/planner`);

    sent = [];
    await sendNudges(env, mailer, APP, at8);
    expect(sent.filter((m) => m.to === a.email)).toEqual([]);
  });

  it("skip people who turned them off and sites that do not mark the holiday", async () => {
    const s1 = await site(b.id);
    await setAlertPrefs(env, await userIdOf(b.email), { answers: true });
    await sendNudges(env, mailer, APP, at8);
    expect(sent.filter((m) => m.to === b.email)).toEqual([]);

    const c = await makeAccount("Quiet Agency");
    const s2 = await site(c.id);
    await setSiteHolidays(env, c.id, s2, ["easter"]);
    await sendNudges(env, mailer, APP, at8);
    expect(sent.filter((m) => m.to === c.email)).toEqual([]);
    expect(s1).toBeTruthy();
  });
});
