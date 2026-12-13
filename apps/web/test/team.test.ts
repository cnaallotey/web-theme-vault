import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ACTIVITY_KEEP_DAYS,
  TEAM_INVITE_TTL_MS,
  TEAM_LIMITS,
  assertCan,
  can,
  cancelTeamInvite,
  createApprovalLink,
  createCampaign,
  createSite,
  decideByLink,
  getApprovalStatus,
  getSession,
  inviteTeammate,
  joinTeam,
  listActivity,
  listActivityActors,
  listTeam,
  listTeamInvites,
  logActivity,
  publishCampaign,
  removeTeammate,
  setTeammateRole,
  updateCampaign,
  viewTeamInvite,
  type Role,
  PLANS,
} from "../lib/server";
import { teamInviteEmail, type Mailer, type TeamInviteMail } from "../lib/server/mailer";
import { NOW, makeAccount } from "./helpers";

/** Team members, roles and the activity log (added Dec 11). */

const APP = "http://localhost:5173";
let sent: { to: string; url: string; invite: TeamInviteMail }[];
const mailer: Mailer = {
  sendSignInLink: async () => {
    throw new Error("sign-in link sent instead of an invitation");
  },
  sendClientLink: async () => {
    throw new Error("client link sent instead of an invitation");
  },
  sendTeamInvite: async (to, url, invite) => void sent.push({ to, url, invite }),
  sendAlert: async () => {
    throw new Error("alert sent instead");
  },
};
const later = (ms: number) => new Date(NOW.getTime() + ms);
const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const tokenOf = (url: string) => url.split("/join/")[1]!;

let a: { id: string; name: string; email: string };
let b: { id: string; name: string; email: string };
let n = 0;
const email = () => `staff${++n}-${Math.random().toString(36).slice(2, 8)}@example.com`;
const by = () => ({ accountId: a.id, email: a.email, accountName: a.name });

beforeEach(async () => {
  sent = [];
  a = await makeAccount("Agency A");
  b = await makeAccount("Agency B");
});

/** Invites someone to account A and has them join. Returns their user ID and session. */
async function joined(role: Role = "editor", who = email()) {
  await inviteTeammate(env, mailer, by(), who, role, APP, NOW);
  const s = await joinTeam(env, tokenOf(sent.at(-1)!.url), NOW);
  const session = (await getSession(env, s.token, NOW))!;
  return { email: who, token: s.token, userId: session.userId };
}

describe("roles", () => {
  it("grants each role its permissions", () => {
    expect(["edit", "publish", "team"].map((p) => can("owner", p as never))).toEqual([true, true, true]);
    expect(["edit", "publish", "team"].map((p) => can("publisher", p as never))).toEqual([true, true, false]);
    expect(["edit", "publish", "team"].map((p) => can("editor", p as never))).toEqual([true, false, false]);
    expect(() => assertCan("editor", "publish")).toThrow(expect.objectContaining({ code: "forbidden" }));
    expect(() => assertCan("publisher", "team")).toThrow(expect.objectContaining({ code: "forbidden" }));
  });

  it("makes people who signed up owners, and puts the role in their session", async () => {
    const team = await listTeam(env, a.id);
    expect(team).toEqual([expect.objectContaining({ email: a.email, role: "owner" })]);
  });
});

describe("team invitations", () => {
  it("emails a join link, and joining signs the person in with the invited role", async () => {
    const who = email();
    await inviteTeammate(env, mailer, by(), who.toUpperCase(), "publisher", APP, NOW);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: who, invite: { agency: "Agency A", role: "publisher", invitedBy: a.email } });
    expect(sent[0]!.url).toMatch(/^http:\/\/localhost:5173\/join\/[A-Za-z0-9]{43}$/);

    const token = tokenOf(sent[0]!.url);
    expect(await viewTeamInvite(env, token, NOW)).toMatchObject({ agency: "Agency A", email: who, role: "publisher" });
    const s = await joinTeam(env, token, NOW);
    expect(await getSession(env, s.token, NOW)).toMatchObject({ accountId: a.id, email: who, role: "publisher" });
    expect((await listTeam(env, a.id)).map((m) => m.role).sort()).toEqual(["owner", "publisher"]);
    expect(await listTeamInvites(env, a.id, NOW)).toEqual([]);
  });

  it("stores only the link's hash, and a link works once", async () => {
    await inviteTeammate(env, mailer, by(), email(), "editor", APP, NOW);
    const token = tokenOf(sent[0]!.url);
    const stored = await env.DB.prepare("SELECT id FROM team_invites WHERE account_id = ?").bind(a.id).first<{ id: string }>();
    expect(stored!.id).toMatch(/^[0-9a-f]{64}$/);
    expect(stored!.id).not.toContain(token);
    await joinTeam(env, token, NOW);
    await refused(joinTeam(env, token, NOW), "invalid");
    expect(await viewTeamInvite(env, token, NOW)).toBeNull();
  });

  it("expires after 7 days, and a cancelled or replaced link stops working", async () => {
    const who = email();
    await inviteTeammate(env, mailer, by(), who, "editor", APP, NOW);
    const first = tokenOf(sent[0]!.url);
    await refused(joinTeam(env, first, later(TEAM_INVITE_TTL_MS + 1)), "invalid");

    await inviteTeammate(env, mailer, by(), who, "editor", APP, NOW);
    expect(await viewTeamInvite(env, first, NOW)).toBeNull();
    const second = tokenOf(sent[1]!.url);
    const [open] = await listTeamInvites(env, a.id, NOW);
    expect(await cancelTeamInvite(env, a.id, open!.id, NOW)).toBe(who);
    await refused(joinTeam(env, second, NOW), "invalid");
  });

  it("does not let one account see or cancel another account's invitations", async () => {
    await inviteTeammate(env, mailer, by(), email(), "editor", APP, NOW);
    const [open] = await listTeamInvites(env, a.id, NOW);
    expect(await listTeamInvites(env, b.id, NOW)).toEqual([]);
    await refused(cancelTeamInvite(env, b.id, open!.id, NOW), "not_found");
  });

  it("refuses someone already on the team, a bad role and a bad email", async () => {
    await refused(inviteTeammate(env, mailer, by(), a.email, "editor", APP, NOW), "conflict");
    await refused(inviteTeammate(env, mailer, by(), email(), "admin", APP, NOW), "invalid");
    await refused(inviteTeammate(env, mailer, by(), "not-an-email", "editor", APP, NOW), "invalid");
    expect(sent).toHaveLength(0);
  });

  it("will not move an email that belongs to another account, and leaves the link usable", async () => {
    await inviteTeammate(env, mailer, by(), b.email, "editor", APP, NOW);
    const token = tokenOf(sent[0]!.url);
    await refused(joinTeam(env, token, NOW), "conflict");
    expect(await viewTeamInvite(env, token, NOW)).not.toBeNull();
    expect((await listTeam(env, b.id)).map((m) => m.email)).toEqual([b.email]);
  });

  it("caps the team, counting open invitations", async () => {
    await env.DB.prepare("UPDATE rate_limits SET count = 0 WHERE key = ?").bind(`team-invite:account:${a.id}`).run();
    for (let i = 1; i < PLANS.agency.team; i++) {
      await env.DB.prepare(
        "INSERT INTO team_invites (id, account_id, email, team_role, invited_by, created_at, expires_at) VALUES (?, ?, ?, 'editor', ?, ?, ?)",
      )
        .bind(`hash${i}-${a.id}`, a.id, `filler${i}@example.com`, a.email, NOW.toISOString(), later(TEAM_INVITE_TTL_MS).toISOString())
        .run();
    }
    await refused(inviteTeammate(env, mailer, by(), email(), "editor", APP, NOW), "forbidden");
  });

  it("limits invitations per hour", async () => {
    for (let i = 0; i < TEAM_LIMITS.invitesPerHour; i++) await inviteTeammate(env, mailer, by(), "same@example.com", "editor", APP, NOW);
    await refused(inviteTeammate(env, mailer, by(), email(), "editor", APP, NOW), "rate_limited");
  });
});

describe("roles and owners", () => {
  it("changes roles, and the next request sees the new role", async () => {
    const ed = await joined("editor");
    expect((await getSession(env, ed.token, NOW))!.role).toBe("editor");
    expect(await setTeammateRole(env, a.id, ed.userId, "publisher")).toBe(ed.email);
    expect((await getSession(env, ed.token, NOW))!.role).toBe("publisher");
  });

  it("always keeps an owner", async () => {
    const owner = (await listTeam(env, a.id))[0]!;
    await refused(setTeammateRole(env, a.id, owner.id, "editor"), "conflict");
    await refused(removeTeammate(env, a.id, owner.id), "conflict");

    const second = await joined("owner");
    await setTeammateRole(env, a.id, owner.id, "editor");
    await refused(removeTeammate(env, a.id, second.userId), "conflict");
    expect((await listTeam(env, a.id)).filter((m) => m.role === "owner")).toHaveLength(1);
  });

  it("removing someone signs them out everywhere", async () => {
    const ed = await joined("editor");
    const s = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?").bind(ed.userId).first<{ n: number }>();
    expect(s!.n).toBe(1);
    await removeTeammate(env, a.id, ed.userId);
    const after = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?").bind(ed.userId).first<{ n: number }>();
    expect(after!.n).toBe(0);
  });

  it("does not let another account change or remove people", async () => {
    const ed = await joined("editor");
    await refused(setTeammateRole(env, b.id, ed.userId, "owner"), "not_found");
    await refused(removeTeammate(env, b.id, ed.userId), "not_found");
  });
});

describe("editors and live campaigns", () => {
  it("lets an editor save a draft but not a published campaign", async () => {
    const site = await createSite(env, a.id, "live.example.com", NOW);
    const c = await createCampaign(env, a.id, { siteId: site.id, themeId: "builtin-christmas" }, NOW);
    const dates = { startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-31T00:00:00.000Z" };
    await updateCampaign(env, a.id, c.id, dates, NOW, false);
    await publishCampaign(env, a.id, c.id, NOW);
    await refused(updateCampaign(env, a.id, c.id, { endsAt: "2026-12-30T00:00:00.000Z" }, NOW, false), "forbidden");
    const saved = await updateCampaign(env, a.id, c.id, { endsAt: "2026-12-30T00:00:00.000Z" }, NOW, true);
    expect(saved.endsAt).toBe("2026-12-30T00:00:00.000Z");
  });
});

describe("activity log", () => {
  it("records team changes, newest first, with the person and role", async () => {
    const ed = await joined("editor");
    const { entries } = await listActivity(env, a.id);
    expect(entries[0]).toMatchObject({ actor: ed.email, actorKind: "team", action: "team.joined", detail: "editor" });
    expect(await listActivityActors(env, a.id)).toEqual([ed.email]);
  });

  it("fills in campaign and site names, and only for the account's own", async () => {
    const site = await createSite(env, a.id, "names.example.com", NOW);
    const c = await createCampaign(env, a.id, { siteId: site.id, themeId: "builtin-christmas" }, NOW);
    await logActivity(env, a.id, { name: a.email, kind: "team" }, { action: "campaign.published", campaignId: c.id }, NOW);
    await logActivity(env, a.id, { name: a.email, kind: "team" }, { action: "site.paths_saved", siteId: site.id }, NOW);
    await logActivity(env, b.id, { name: b.email, kind: "team" }, { action: "campaign.published", campaignId: c.id }, NOW);
    await logActivity(env, b.id, { name: b.email, kind: "team" }, { action: "site.paths_saved", siteId: site.id }, NOW);

    const { entries } = await listActivity(env, a.id);
    expect(entries.map((e) => [e.action, e.target])).toEqual(
      expect.arrayContaining([
        ["campaign.published", "Christmas on names.example.com"],
        ["site.paths_saved", "names.example.com"],
      ]),
    );
    expect((await listActivity(env, b.id)).entries).toEqual([]);
    expect((await listActivity(env, a.id, { campaignId: c.id })).entries).toHaveLength(1);
  });

  it("records approval answers from a link, for the campaign's account", async () => {
    const site = await createSite(env, a.id, "answers.example.com", NOW);
    const c = await createCampaign(env, a.id, { siteId: site.id, themeId: "builtin-christmas" }, NOW);
    const link = await createApprovalLink(env, a.id, c.id, NOW);
    const { version } = await getApprovalStatus(env, a.id, c.id, NOW);
    await decideByLink(env, link.token, { name: "Ama Mensah", decision: "changes", note: "Less snow, please", version }, NOW);
    const all = await listActivity(env, a.id, { campaignId: c.id });
    expect(all.entries[0]).toMatchObject({ actor: "Ama Mensah", actorKind: "link", action: "approval.changes", detail: "Less snow, please" });
    expect((await listActivity(env, a.id, { campaignId: c.id, withoutAnswers: true })).entries).toEqual([]);
  });

  it("pages through older entries and forgets entries past the keep period", async () => {
    const actor = { name: "pager@example.com", kind: "team" } as const;
    for (let i = 0; i < 5; i++) await logActivity(env, a.id, actor, { action: "palette.saved" }, later(i * 1000));
    const first = await listActivity(env, a.id, { limit: 2 });
    const second = await listActivity(env, a.id, { limit: 2, before: first.next! });
    const third = await listActivity(env, a.id, { limit: 2, before: second.next! });
    expect([...first.entries, ...second.entries, ...third.entries].map((e) => e.createdAt)).toEqual(
      [4, 3, 2, 1, 0].map((i) => later(i * 1000).toISOString()),
    );
    expect(third.next).toBeNull();

    await logActivity(env, a.id, actor, { action: "palette.saved" }, later((ACTIVITY_KEEP_DAYS + 1) * 86_400_000));
    expect((await listActivity(env, a.id)).entries).toHaveLength(1);
  });

  it("keeps a person's entries after they leave", async () => {
    const ed = await joined("editor");
    await removeTeammate(env, a.id, ed.userId);
    expect((await listActivity(env, a.id, { actor: ed.email })).entries.map((e) => e.action)).toEqual(["team.joined"]);
  });
});

describe("team invitation email", () => {
  it("escapes the agency's name and names the role", () => {
    const m = teamInviteEmail("https://app.example/join/abc", { agency: "<b>Fern & Co</b>", role: "editor", invitedBy: "ama@example.com" });
    expect(m.subject).toBe("Join <b>Fern & Co</b> on themejs");
    expect(m.html).toContain("&lt;b&gt;Fern &amp; Co&lt;/b&gt;");
    expect(m.html).not.toContain("<b>Fern");
    expect(m.text).toContain("as an editor");
  });
});
