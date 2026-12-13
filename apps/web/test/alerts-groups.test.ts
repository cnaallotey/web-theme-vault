import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ALERT_BATCH,
  GROUP_LIMITS,
  approvalStatusOf,
  createApprovalLink,
  createCampaign,
  createClient,
  createGroup,
  createSite,
  decideByLink,
  getAlertPrefs,
  getCampaign,
  getGroup,
  listGroups,
  notifyAnswer,
  publishCampaign,
  publishGroup,
  sendDueAlerts,
  setAlertPrefs,
  setGroupDates,
  setSiteClient,
  switchOffGroup,
  updateCampaign,
} from "../lib/server";
import { answerEmail, roughly, utcWhen } from "../lib/server/alert-mail";
import type { Mail, Mailer } from "../lib/server/mailer";
import { NOW, makeAccount, publishedConfig } from "./helpers";

/** Email alerts and campaign groups (added Dec 11). */

const APP = "http://localhost:5173";
const HOUR = 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });

let sent: { to: string; mail: Mail }[];
let failFor: string | null;
const mailer: Mailer = {
  sendSignInLink: async () => {
    throw new Error("sign-in link sent instead of an alert");
  },
  sendClientLink: async () => {
    throw new Error("client link sent instead of an alert");
  },
  sendTeamInvite: async () => {
    throw new Error("invitation sent instead of an alert");
  },
  sendAlert: async (to, mail) => {
    if (to === failFor) throw new Error("mail server down");
    sent.push({ to, mail });
  },
};

let a: { id: string; name: string; email: string };
let b: { id: string; name: string; email: string };

/** Adds someone to the account; returns their email, unique across tests (storage is shared in this file). */
let people = 0;
async function addPerson(accountId: string, name: string) {
  const email = `${name}-${++people}-${Math.random().toString(36).slice(2, 6)}@fern.test`;
  await env.DB.prepare("INSERT INTO users (id, account_id, email, team_role, created_at) VALUES (?, ?, ?, 'editor', ?)")
    .bind(`usr_${Math.random().toString(36).slice(2)}`, accountId, email, NOW.toISOString())
    .run();
  return email;
}
const userIdOf = async (email: string) => (await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first<{ id: string }>())!.id;

async function site(accountId: string, domain: string, seen: boolean | string = true) {
  const s = await createSite(env, accountId, domain, NOW);
  if (seen) await env.DB.prepare("UPDATE sites SET last_seen_at = ? WHERE id = ?").bind(seen === true ? NOW.toISOString() : seen, s.id).run();
  return s.id;
}

/** A campaign published with these dates, written straight to D1 so past dates are allowed. */
async function published(accountId: string, siteId: string, startsAt: string, endsAt: string, repeat: "yearly" | null = null) {
  const c = await createCampaign(env, accountId, { siteId, themeId: "builtin-christmas" }, NOW);
  await env.DB.prepare("UPDATE campaigns SET starts_at = ?, ends_at = ?, repeat = ?, status = 'published' WHERE id = ?").bind(startsAt, endsAt, repeat, c.id).run();
  return c.id;
}

beforeEach(async () => {
  sent = [];
  failFor = null;
  // The alerts job reads every account, so start each test from no published campaigns.
  await env.DB.prepare("UPDATE campaigns SET status = 'off' WHERE status = 'published'").run();
  a = await makeAccount("Fern & Co");
  b = await makeAccount("Other Agency");
});

describe("alert choices", () => {
  it("are all on to start with, and each person changes only their own", async () => {
    const ama = await addPerson(a.id, "ama");
    const owner = await userIdOf(a.email);
    expect(await getAlertPrefs(env, owner)).toEqual({ answers: true, starting: true, ending: true, nudges: true });
    expect(await setAlertPrefs(env, owner, { answers: true })).toEqual({ answers: true, starting: false, ending: false, nudges: false });
    expect(await getAlertPrefs(env, await userIdOf(ama))).toEqual({ answers: true, starting: true, ending: true, nudges: true });
  });
});

describe("answer alerts", () => {
  it("email the campaign's own team who want them, and nobody else", async () => {
    const ama = await addPerson(a.id, "ama");
    const quiet = await addPerson(a.id, "quiet");
    await setAlertPrefs(env, await userIdOf(quiet), { starting: true });
    const siteId = await site(a.id, "kofi.example.com");
    const campaignId = (await createCampaign(env, a.id, { siteId, themeId: "builtin-christmas" }, NOW)).id;

    const n = await notifyAnswer(env, mailer, APP, campaignId, { decision: "changes", name: "Kofi", note: "Make the snow slower" });
    expect(n).toBe(2);
    expect(sent.map((s) => s.to).sort()).toEqual([ama, a.email].sort());
    expect(sent[0]!.mail.subject).toBe("Kofi asked for changes to Christmas on kofi.example.com");
    expect(sent[0]!.mail.text).toContain("Make the snow slower");
    expect(sent[0]!.mail.text).toContain(`${APP}/campaigns/${campaignId}`);
    expect(sent[0]!.mail.text).toContain(`${APP}/team#emails`);
  });

  it("are sent when someone answers on an approval link, and a failed email never loses the answer", async () => {
    const siteId = await site(a.id, "kofi.example.com");
    const campaignId = (await createCampaign(env, a.id, { siteId, themeId: "builtin-christmas" }, NOW)).id;
    const { token } = await createApprovalLink(env, a.id, campaignId, NOW);
    const version = (await approvalStatusOf(env, campaignId, NOW)).version;

    await decideByLink(env, token, { decision: "approved", version, name: "Kofi" }, NOW, (id, answer) => notifyAnswer(env, mailer, APP, id, answer));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.mail.subject).toBe("Kofi approved Christmas on kofi.example.com");

    const status = await decideByLink(env, token, { decision: "approved", version, name: "Kofi again" }, NOW, async () => {
      throw new Error("mail server down");
    });
    expect(status.latest?.name).toBe("Kofi again");
  });

  it("escape names and notes, and keep the subject on one line", () => {
    const mail = answerEmail(
      { agency: "Fern & Co", theme: "Christmas", domain: "kofi.example.com", url: `${APP}/campaigns/x` },
      { decision: "changes", name: "<img src=x onerror=alert(1)>\nBcc: a@b.c", client: "Kofi's <b>Bakery</b>", note: "<script>alert(1)</script>" },
      `${APP}/team#emails`,
    );
    expect(mail.html).not.toMatch(/<script|<img|<b>/);
    expect(mail.html).toContain("&lt;script&gt;");
    expect(mail.html).toContain("Fern &amp; Co");
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });
});

describe("the alerts job", () => {
  it("announces a run that starts within a day, once, with what to check", async () => {
    const client = (await createClient(env, a.id, "Kofi's Bakery", NOW)).id;
    const siteId = await site(a.id, "kofi.example.com", false);
    await setSiteClient(env, a.id, siteId, client);
    const id = await published(a.id, siteId, at(20 * HOUR), at(200 * HOUR));
    await addPerson(b.id, "outsider");

    expect(await sendDueAlerts(env, mailer, APP, NOW)).toEqual({ announced: 1, emails: 1 });
    expect(sent[0]!.to).toBe(a.email);
    const { subject, text } = sent[0]!.mail;
    expect(subject).toBe("Christmas on kofi.example.com starts in about 20 hours");
    expect(text).toContain(utcWhen(Date.parse(at(20 * HOUR))));
    expect(text).toContain("The script has not been detected on kofi.example.com yet");
    expect(text).toContain("Kofi's Bakery has not approved it.");
    expect(text).toContain(`${APP}/campaigns/${id}`);

    // The next go of the job, and one 15 minutes later, send nothing more.
    expect(await sendDueAlerts(env, mailer, APP, NOW)).toEqual({ announced: 0, emails: 0 });
    expect(await sendDueAlerts(env, mailer, APP, new Date(NOW.getTime() + 15 * 60_000))).toEqual({ announced: 0, emails: 0 });
    expect(sent).toHaveLength(1);
  });

  it("says there is nothing to do when the site and the client are ready", async () => {
    const siteId = await site(a.id, "ready.example.com");
    await published(a.id, siteId, at(5 * HOUR), at(50 * HOUR));
    await sendDueAlerts(env, mailer, APP, NOW);
    expect(sent[0]!.mail.text).toContain("Nothing to do: it goes live on its own.");
  });

  it("skips runs too close, too far, drafts and switched-off campaigns", async () => {
    const s1 = await site(a.id, "one.example.com");
    const s2 = await site(a.id, "two.example.com");
    const s3 = await site(a.id, "three.example.com");
    await published(a.id, s1, at(HOUR / 2), at(100 * HOUR)); // starts in 30 minutes
    await published(a.id, s2, at(25 * HOUR), at(100 * HOUR)); // starts in 25 hours
    const draft = await createCampaign(env, a.id, { siteId: s3, themeId: "builtin-christmas" }, NOW);
    await updateCampaign(env, a.id, draft.id, { startsAt: at(10 * HOUR), endsAt: at(100 * HOUR) }, NOW);
    expect(await sendDueAlerts(env, mailer, APP, NOW)).toEqual({ announced: 0, emails: 0 });
  });

  it("announces the end of a live run, and when a yearly one comes back", async () => {
    const s1 = await site(a.id, "once.example.com");
    const s2 = await site(a.id, "yearly.example.com");
    await published(a.id, s1, at(-48 * HOUR), at(10 * HOUR));
    // First run a year ago; this year's run ends in 6 hours.
    await published(a.id, s2, "2025-12-01T00:00:00.000Z", "2025-12-10T18:00:00.000Z", "yearly");
    expect(await sendDueAlerts(env, mailer, APP, NOW)).toEqual({ announced: 2, emails: 2 });
    const once = sent.find((s) => s.mail.subject.includes("once.example.com"))!.mail;
    const yearly = sent.find((s) => s.mail.subject.includes("yearly.example.com"))!.mail;
    expect(once.subject).toBe(`Christmas on once.example.com ends in ${roughly(10 * HOUR)}`);
    expect(once.text).toContain("It does not repeat.");
    expect(yearly.text).toContain(`comes back on ${utcWhen(Date.parse("2027-12-01T00:00:00.000Z"))}`);
  });

  it("announces a yearly campaign's start every year", async () => {
    const siteId = await site(a.id, "yearly.example.com");
    await published(a.id, siteId, "2025-12-11T06:00:00.000Z", "2025-12-20T00:00:00.000Z", "yearly");
    expect((await sendDueAlerts(env, mailer, APP, NOW)).announced).toBe(1);
    expect(sent[0]!.mail.text).toContain(utcWhen(Date.parse("2026-12-11T06:00:00.000Z")));
    const nextYear = new Date("2027-12-10T12:00:00.000Z");
    expect((await sendDueAlerts(env, mailer, APP, nextYear)).announced).toBe(1);
  });

  it("emails only the people who want it, and one failed email does not stop the others", async () => {
    const ama = await addPerson(a.id, "ama");
    const kwame = await addPerson(a.id, "kwame");
    await setAlertPrefs(env, await userIdOf(kwame), { answers: true, ending: true });
    failFor = a.email;
    const siteId = await site(a.id, "kofi.example.com");
    await published(a.id, siteId, at(3 * HOUR), at(30 * HOUR));
    expect(await sendDueAlerts(env, mailer, APP, NOW)).toEqual({ announced: 1, emails: 1 });
    expect(sent.map((s) => s.to)).toEqual([ama]);
  });

  it("announces at most a batch at a time, and the rest on the next go", async () => {
    const extra = 3;
    // More sites than any plan allows, so they are put in directly (plans, Dec 13).
    for (let i = 0; i < ALERT_BATCH + extra; i++) {
      const siteId = `site_batch${i}_${a.id}`;
      await env.DB.prepare("INSERT INTO sites (id, account_id, domain, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)").bind(siteId, a.id, `s${i}.example.com`, NOW.toISOString(), NOW.toISOString()).run();
      await published(a.id, siteId, at(5 * HOUR), at(6 * HOUR));
    }
    expect((await sendDueAlerts(env, mailer, APP, NOW)).announced).toBe(ALERT_BATCH);
    expect((await sendDueAlerts(env, mailer, APP, NOW)).announced).toBe(extra);
  }, 20_000); // sets up 53 sites and campaigns, slow while the whole suite runs at once
});

describe("campaign groups", () => {
  const dates = () => ({ startsAt: at(48 * HOUR), endsAt: at(240 * HOUR) });

  it("put one theme on several sites as drafts with the same dates", async () => {
    const s1 = await site(a.id, "one.example.com");
    const s2 = await site(a.id, "two.example.com");
    const g = await createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [s1, s2, s1], ...dates() }, NOW);
    expect(g.name).toBe("Christmas on 2 sites");
    expect(g.campaignIds).toHaveLength(2);
    for (const id of g.campaignIds) {
      const c = await getCampaign(env, a.id, id, NOW);
      expect(c).toMatchObject({ status: "draft", groupId: g.id, startsAt: dates().startsAt, endsAt: dates().endsAt });
      expect(c.settings.banner?.text).toBe("Merry Christmas! Our holiday sale is on.");
    }
    const view = await getGroup(env, a.id, g.id, NOW);
    expect(view.campaigns.map((c) => c.domain)).toEqual(["one.example.com", "two.example.com"]);
    expect((await listGroups(env, a.id, NOW))[0]).toMatchObject({ id: g.id, total: 2, counts: { draft: 2 } });
  });

  it("refuse other accounts' sites, missing dates and too many sites, and make nothing", async () => {
    const mine = await site(a.id, "mine.example.com");
    const theirs = await site(b.id, "theirs.example.com");
    await refused(createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [mine, theirs], ...dates() }, NOW), "not_found");
    await refused(createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [mine], startsAt: null, endsAt: null }, NOW), "invalid");
    await refused(createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [], ...dates() }, NOW), "invalid");
    const many = Array.from({ length: GROUP_LIMITS.sites + 1 }, (_, i) => `site_${i}`);
    await refused(createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: many, ...dates() }, NOW), "invalid");
    expect(await listGroups(env, a.id, NOW)).toEqual([]);
    const { n } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM campaigns WHERE site_id = ?").bind(mine).first<{ n: number }>())!;
    expect(n).toBe(0);
  });

  it("are seen and changed only by their own account", async () => {
    const g = await createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [await site(a.id, "one.example.com")], ...dates() }, NOW);
    await refused(getGroup(env, b.id, g.id, NOW), "not_found");
    await refused(publishGroup(env, b.id, g.id, NOW), "not_found");
    await refused(switchOffGroup(env, b.id, g.id, NOW), "not_found");
    await refused(setGroupDates(env, b.id, g.id, dates(), NOW), "not_found");
    expect(await listGroups(env, b.id, NOW)).toEqual([]);
  });

  it("publish together, skipping a site whose dates clash and reporting it", async () => {
    const s1 = await site(a.id, "one.example.com");
    const s2 = await site(a.id, "two.example.com");
    // two.example.com already runs something over these dates.
    const other = await createCampaign(env, a.id, { siteId: s2, themeId: "builtin-christmas" }, NOW);
    await updateCampaign(env, a.id, other.id, { startsAt: at(24 * HOUR), endsAt: at(100 * HOUR) }, NOW);
    await publishCampaign(env, a.id, other.id, NOW);
    const g = await createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [s1, s2], ...dates() }, NOW);

    const outcomes = await publishGroup(env, a.id, g.id, NOW);
    expect(outcomes.map((o) => [o.domain, o.ok])).toEqual([
      ["one.example.com", true],
      ["two.example.com", false],
    ]);
    expect(outcomes[1]!.message).toMatch(/overlap/);
    expect((await publishedConfig(s1))?.campaigns).toHaveLength(1);
    // Published ones are left alone the next time.
    expect((await publishGroup(env, a.id, g.id, NOW)).map((o) => o.domain)).toEqual(["two.example.com"]);
  });

  it("switch off together, taking the theme off every site", async () => {
    const s1 = await site(a.id, "one.example.com");
    const s2 = await site(a.id, "two.example.com");
    const g = await createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [s1, s2], ...dates() }, NOW);
    await publishGroup(env, a.id, g.id, NOW);
    expect((await switchOffGroup(env, a.id, g.id, NOW)).every((o) => o.ok)).toBe(true);
    expect((await publishedConfig(s1))?.campaigns).toEqual([]);
    expect((await publishedConfig(s2))?.campaigns).toEqual([]);
    expect(await switchOffGroup(env, a.id, g.id, NOW)).toEqual([]);
  });

  it("change every site's dates, but an editor changes only the drafts", async () => {
    const s1 = await site(a.id, "one.example.com");
    const s2 = await site(a.id, "two.example.com");
    const g = await createGroup(env, a.id, a.email, { themeId: "builtin-christmas", siteIds: [s1, s2], ...dates() }, NOW);
    await publishCampaign(env, a.id, g.campaignIds[0]!, NOW);
    const later = { startsAt: at(72 * HOUR), endsAt: at(300 * HOUR) };

    const asEditor = await setGroupDates(env, a.id, g.id, later, NOW, false);
    expect(asEditor.map((o) => [o.domain, o.ok])).toEqual([
      ["one.example.com", false],
      ["two.example.com", true],
    ]);
    expect((await getCampaign(env, a.id, g.campaignIds[0]!, NOW)).startsAt).toBe(dates().startsAt);
    expect((await getCampaign(env, a.id, g.campaignIds[1]!, NOW)).startsAt).toBe(later.startsAt);

    expect((await setGroupDates(env, a.id, g.id, later, NOW)).every((o) => o.ok)).toBe(true);
    expect((await getCampaign(env, a.id, g.campaignIds[0]!, NOW)).startsAt).toBe(later.startsAt);
    await refused(setGroupDates(env, a.id, g.id, { startsAt: at(-48 * HOUR), endsAt: at(-24 * HOUR) }, NOW), "invalid");
  });
});
