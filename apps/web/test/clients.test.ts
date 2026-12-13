import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  CLIENT_LIMITS,
  INVITE_TTL_MS,
  LINK_TTL_MS,
  clientCampaignPreview,
  consumeClientToken,
  consumeLoginToken,
  createCampaign,
  createClient,
  createSite,
  decideAsMember,
  deleteClient,
  deleteClientSession,
  getClient,
  getClientCampaign,
  getClientSession,
  getSite,
  inviteMember,
  listClients,
  listMembers,
  listWorkspaces,
  removeMember,
  renameClient,
  requestClientLink,
  setSiteClient,
  switchOffCampaign,
  publishCampaign,
  updateCampaign,
  PLANS,
} from "../lib/server";
import { clientEmail, type ClientInvite, type Mailer } from "../lib/server/mailer";
import { NOW, makeAccount } from "./helpers";

/** Client workspaces and the client pages' sign-in (added Dec 7). */

const APP = "http://localhost:5173";
let sent: { to: string; url: string; invite?: ClientInvite }[];
const mailer: Mailer = {
  sendSignInLink: async () => {
    throw new Error("dashboard link sent to a client");
  },
  sendClientLink: async (to, url, invite) => void sent.push({ to, url, invite }),
  sendTeamInvite: async () => {
    throw new Error("team invitation sent to a client");
  },
  sendAlert: async () => {
    throw new Error("alert sent instead");
  },
};
const tokenFrom = (url: string) => new URL(url).searchParams.get("token")!;
const later = (ms: number) => new Date(NOW.getTime() + ms);
const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });

let a: { id: string };
let b: { id: string };
let siteA: string;
let siteA2: string;
let campaignA: string;
let clientA: string;
let n = 0;
const email = () => `client${++n}-${Math.random().toString(36).slice(2, 8)}@example.com`;

beforeEach(async () => {
  sent = [];
  a = await makeAccount("Agency A");
  b = await makeAccount("Agency B");
  siteA = (await createSite(env, a.id, "bakery.example.com", NOW)).id;
  siteA2 = (await createSite(env, a.id, "other-client.example.com", NOW)).id;
  campaignA = (await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW)).id;
  clientA = (await createClient(env, a.id, "Kofi's Bakery", NOW)).id;
  await setSiteClient(env, a.id, siteA, clientA);
});

/** Invites someone and signs them in on the client pages. */
async function member(clientId = clientA, accountId = a.id) {
  const who = email();
  await inviteMember(env, mailer, accountId, clientId, who, APP, NOW);
  const s = await consumeClientToken(env, tokenFrom(sent.at(-1)!.url), NOW);
  return { email: who, token: s.token };
}

describe("clients", () => {
  it("belong to one account: another account cannot see, change or use them", async () => {
    expect((await listClients(env, a.id)).map((c) => c.name)).toEqual(["Kofi's Bakery"]);
    expect(await listClients(env, b.id)).toEqual([]);
    await refused(getClient(env, b.id, clientA), "not_found");
    await refused(renameClient(env, b.id, clientA, "Mine now"), "not_found");
    await refused(deleteClient(env, b.id, clientA), "not_found");
    await refused(inviteMember(env, mailer, b.id, clientA, email(), APP, NOW), "not_found");
    await refused(listMembers(env, b.id, clientA), "not_found");
    // A site cannot be put under another account's client, nor another account's site under yours.
    const siteB = (await createSite(env, b.id, "b.example.com", NOW)).id;
    await refused(setSiteClient(env, b.id, siteB, clientA), "not_found");
    await refused(setSiteClient(env, a.id, siteB, clientA), "not_found");
  });

  it("have names that are unique per account and plain text", async () => {
    await refused(createClient(env, a.id, "kofi's bakery", NOW), "conflict");
    await refused(createClient(env, a.id, "", NOW), "invalid");
    await refused(createClient(env, a.id, "x".repeat(CLIENT_LIMITS.name + 1), NOW), "invalid");
    await expect(createClient(env, b.id, "Kofi's Bakery", NOW)).resolves.toMatchObject({ name: "Kofi's Bakery" });
    const other = (await createClient(env, a.id, "Ama Wear", NOW)).id;
    await refused(renameClient(env, a.id, other, "Kofi's Bakery"), "conflict");
  });

  it("count their sites and people, and leave the sites behind when deleted", async () => {
    await member();
    expect(await getClient(env, a.id, clientA)).toMatchObject({ siteCount: 1, memberCount: 1 });
    expect((await getSite(env, a.id, siteA)).clientId).toBe(clientA);
    await deleteClient(env, a.id, clientA);
    expect((await getSite(env, a.id, siteA)).clientId).toBeNull();
    expect(await listClients(env, a.id)).toEqual([]);
  });
});

describe("invitations and client sign-in", () => {
  it("email a client link with the agency's and client's names, valid for a week", async () => {
    const who = email();
    await inviteMember(env, mailer, a.id, clientA, who, APP, NOW);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: who, invite: { agency: "Agency A", client: "Kofi's Bakery" } });
    expect(sent[0]!.url).toMatch(/^http:\/\/localhost:5173\/client\/verify\?token=[A-Za-z0-9]{43}$/);
    await refused(consumeClientToken(env, tokenFrom(sent[0]!.url), later(INVITE_TTL_MS + 1000)), "invalid");
    await expect(consumeClientToken(env, tokenFrom(sent[0]!.url), later(INVITE_TTL_MS - 1000))).resolves.toHaveProperty("token");
  });

  it("show the agency's names as text, never as markup", () => {
    const mail = clientEmail("https://app.example.com/client/verify?token=x&y=1", { agency: '<img src=x onerror="alert(1)">', client: "A & B" });
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(mail.html).toContain("A &amp; B");
    expect(mail.html).toContain("token=x&amp;y=1");
    expect(mail.subject).not.toContain("<img");
  });

  it("add each person once, and send a fresh link when invited again", async () => {
    const who = email();
    await inviteMember(env, mailer, a.id, clientA, who, APP, NOW);
    await inviteMember(env, mailer, a.id, clientA, who.toUpperCase(), APP, NOW);
    expect(await listMembers(env, a.id, clientA)).toHaveLength(1);
    expect(sent).toHaveLength(2);
    await refused(inviteMember(env, mailer, a.id, clientA, "not an email", APP, NOW), "invalid");
  });

  it("are rate limited per account", async () => {
    // Sending the same invitation again counts too.
    const who = email();
    for (let i = 0; i < CLIENT_LIMITS.invitesPerHour; i++) await inviteMember(env, mailer, a.id, clientA, who, APP, NOW);
    await refused(inviteMember(env, mailer, a.id, clientA, who, APP, NOW), "rate_limited");
  });

  it("stop at the most people a client can have", async () => {
    const stmt = env.DB.prepare("INSERT INTO client_members (id, client_id, email, created_at) VALUES (?, ?, ?, ?)");
    await env.DB.batch(Array.from({ length: PLANS.agency.peoplePerClient }, (_, i) => stmt.bind(`m${i}`, clientA, `p${i}@example.com`, NOW.toISOString())));
    await refused(inviteMember(env, mailer, a.id, clientA, email(), APP, NOW), "invalid");
    expect(sent).toEqual([]);
  });

  it("work once, and only on the client pages: dashboard and client links are not interchangeable", async () => {
    const who = email();
    await inviteMember(env, mailer, a.id, clientA, who, APP, NOW);
    const token = tokenFrom(sent[0]!.url);
    await refused(consumeLoginToken(env, token, NOW), "invalid");
    const s = await consumeClientToken(env, token, NOW);
    await refused(consumeClientToken(env, token, NOW), "invalid");
    expect(await getClientSession(env, s.token, NOW)).toEqual({ email: who });
    await deleteClientSession(env, s.token);
    expect(await getClientSession(env, s.token, NOW)).toBeNull();
  });

  it("send a sign-in link only to invited people, valid 15 minutes, saying the same either way", async () => {
    const who = email();
    await inviteMember(env, mailer, a.id, clientA, who, APP, NOW);
    sent = [];
    await requestClientLink(env, mailer, { email: email(), ip: "198.51.100.200", appOrigin: APP }, NOW);
    expect(sent).toEqual([]);
    await requestClientLink(env, mailer, { email: who, ip: "198.51.100.201", appOrigin: APP }, NOW);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.invite).toBeUndefined();
    await refused(consumeClientToken(env, tokenFrom(sent[0]!.url), later(LINK_TTL_MS + 1000)), "invalid");
  });

  it("stop working once the person is removed", async () => {
    const who = email();
    const m = await inviteMember(env, mailer, a.id, clientA, who, APP, NOW);
    await refused(removeMember(env, b.id, clientA, m.id), "not_found");
    await removeMember(env, a.id, clientA, m.id);
    await refused(consumeClientToken(env, tokenFrom(sent[0]!.url), NOW), "invalid");
  });
});

describe("what a client member sees", () => {
  it("only the sites of clients they were invited to, and their campaigns except switched-off ones", async () => {
    const otherClient = (await createClient(env, a.id, "Ama Wear", NOW)).id;
    await setSiteClient(env, a.id, siteA2, otherClient);
    await createCampaign(env, a.id, { siteId: siteA2, themeId: "builtin-christmas" }, NOW);
    const m = await member();

    const ws = await listWorkspaces(env, m.email, NOW);
    expect(ws.map((w) => [w.clientName, w.agencyName])).toEqual([["Kofi's Bakery", "Agency A"]]);
    expect(ws[0]!.sites.map((s) => s.domain)).toEqual(["bakery.example.com"]);
    expect(ws[0]!.sites[0]!.campaigns.map((c) => c.id)).toEqual([campaignA]);

    await updateCampaign(env, a.id, campaignA, { startsAt: "2026-12-11T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" }, NOW);
    await publishCampaign(env, a.id, campaignA, NOW);
    await switchOffCampaign(env, a.id, campaignA, NOW);
    expect((await listWorkspaces(env, m.email, NOW))[0]!.sites[0]!.campaigns).toEqual([]);
    await refused(getClientCampaign(env, m.email, campaignA, NOW), "not_found");
  });

  it("nothing of a site moved to another client, or of anyone after removal", async () => {
    const m = await member();
    await expect(getClientCampaign(env, m.email, campaignA, NOW)).resolves.toMatchObject({ domain: "bakery.example.com", agencyName: "Agency A" });
    await setSiteClient(env, a.id, siteA, null);
    await refused(getClientCampaign(env, m.email, campaignA, NOW), "not_found");
    await refused(clientCampaignPreview(env, m.email, campaignA, NOW), "not_found");
    await setSiteClient(env, a.id, siteA, clientA);
    const [mem] = await listMembers(env, a.id, clientA);
    await removeMember(env, a.id, clientA, mem!.id);
    expect(await listWorkspaces(env, m.email, NOW)).toEqual([]);
    await refused(getClientCampaign(env, m.email, campaignA, NOW), "not_found");
  });

  it("nothing through a client of another account, even if the database pointed a site at it", async () => {
    const clientB = (await createClient(env, b.id, "Sneaky", NOW)).id;
    const m = await member(clientB, b.id);
    // Not possible through the app (setSiteClient checks); the reads check it again.
    await env.DB.prepare("UPDATE sites SET client_id = ? WHERE id = ?").bind(clientB, siteA).run();
    expect((await listWorkspaces(env, m.email, NOW))[0]!.sites).toEqual([]);
    await refused(getClientCampaign(env, m.email, campaignA, NOW), "not_found");
    await refused(decideAsMember(env, m.email, campaignA, { decision: "approved", version: "x" }, NOW), "not_found");
  });

  it("a preview of a campaign they can see", async () => {
    const m = await member();
    const p = await clientCampaignPreview(env, m.email, campaignA, NOW);
    expect(p.siteId).toBe(siteA);
  });
});
