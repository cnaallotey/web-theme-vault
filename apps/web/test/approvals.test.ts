import { env } from "cloudflare:test";
import { previewConfigKey } from "@theme/shared";
import { beforeEach, describe, expect, it } from "vitest";
import {
  APPROVAL_LIMITS,
  APPROVAL_TTL_MS,
  cancelApprovalLink,
  createApprovalLink,
  createCampaign,
  createClient,
  createSite,
  decideAsMember,
  decideByLink,
  getApprovalStatus,
  previewFromLink,
  setSiteClient,
  updateCampaign,
  viewApprovalLink,
  getCampaign,
} from "../lib/server";
import { NOW, makeAccount } from "./helpers";

/** Approval links (added Dec 7). */

let a: { id: string };
let b: { id: string };
let siteA: string;
let campaignA: string;
const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const later = (ms: number) => new Date(NOW.getTime() + ms);

beforeEach(async () => {
  a = await makeAccount("Agency A");
  b = await makeAccount("Agency B");
  siteA = (await createSite(env, a.id, "shop.example.com", NOW)).id;
  campaignA = (await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW)).id;
});

const currentVersion = async (token: string) => (await viewApprovalLink(env, token, NOW)).status.version;

describe("approval links", () => {
  it("are made only by the campaign's own account", async () => {
    await refused(createApprovalLink(env, b.id, campaignA, NOW), "not_found");
    await refused(cancelApprovalLink(env, b.id, campaignA, NOW), "not_found");
    await refused(getApprovalStatus(env, b.id, campaignA, NOW), "not_found");
  });

  it("show the campaign with the agency's and client's names, and nothing else of the account", async () => {
    const client = (await createClient(env, a.id, "Kofi's Bakery", NOW)).id;
    await setSiteClient(env, a.id, siteA, client);
    const { token, expiresAt, replaced } = await createApprovalLink(env, a.id, campaignA, NOW);
    expect(token).toMatch(/^[A-Za-z0-9]{43}$/);
    expect(expiresAt).toBe(later(APPROVAL_TTL_MS).toISOString());
    expect(replaced).toBe(false);
    const view = await viewApprovalLink(env, token, NOW);
    expect(view).toMatchObject({ agencyName: "Agency A", clientName: "Kofi's Bakery", domain: "shop.example.com", themeName: "Christmas", state: "draft" });
    expect(view.status.state).toBe("none");
    expect(JSON.stringify(view)).not.toContain(a.id);
    // Only the hash is stored.
    const stored = await env.DB.prepare("SELECT id FROM approval_links").all<{ id: string }>();
    expect(stored.results.map((r) => r.id)).not.toContain(token);
  });

  it("stop working when replaced, stopped or expired", async () => {
    const first = (await createApprovalLink(env, a.id, campaignA, NOW)).token;
    const second = await createApprovalLink(env, a.id, campaignA, NOW);
    expect(second.replaced).toBe(true);
    await refused(viewApprovalLink(env, first, NOW), "not_found");
    await expect(viewApprovalLink(env, second.token, NOW)).resolves.toBeDefined();
    await refused(viewApprovalLink(env, second.token, later(APPROVAL_TTL_MS + 1)), "not_found");
    await cancelApprovalLink(env, a.id, campaignA, NOW);
    await refused(viewApprovalLink(env, second.token, NOW), "not_found");
    await refused(viewApprovalLink(env, "nope", NOW), "not_found");
    expect((await getApprovalStatus(env, a.id, campaignA, NOW)).link).toBeNull();
  });

  it("open a private preview of the saved campaign, a limited number of times an hour", async () => {
    const { token } = await createApprovalLink(env, a.id, campaignA, NOW);
    const p = await previewFromLink(env, token, NOW);
    expect(p.siteId).toBe(siteA);
    expect(await env.CONFIG_KV.get(previewConfigKey(p.token))).not.toBeNull();
    for (let i = 1; i < APPROVAL_LIMITS.previewsPerHour; i++) await previewFromLink(env, token, NOW);
    await refused(previewFromLink(env, token, NOW), "rate_limited");
  });
});

describe("decisions", () => {
  it("need a name on the link, and a note when asking for changes", async () => {
    const { token } = await createApprovalLink(env, a.id, campaignA, NOW);
    const version = await currentVersion(token);
    await refused(decideByLink(env, token, { decision: "approved", version }, NOW), "invalid");
    await refused(decideByLink(env, token, { decision: "approved", version, name: "x".repeat(81) }, NOW), "invalid");
    await refused(decideByLink(env, token, { decision: "changes", version, name: "Ama" }, NOW), "invalid");
    await refused(decideByLink(env, token, { decision: "publish", version, name: "Ama" }, NOW), "invalid");
    await refused(decideByLink(env, token, { decision: "changes", version, name: "Ama", note: "x".repeat(1001) }, NOW), "invalid");
    const s = await decideByLink(env, token, { decision: "changes", version, name: "Ama  Mensah", note: "Greener, please.\nAnd no popup." }, NOW);
    expect(s.state).toBe("changes");
    expect(s.latest).toMatchObject({ name: "Ama Mensah", via: "link", note: "Greener, please.\nAnd no popup.", current: true });
  });

  it("cover exactly the version shown: a change afterwards shows, and a stale page is refused", async () => {
    const { token } = await createApprovalLink(env, a.id, campaignA, NOW);
    const v1 = await currentVersion(token);
    expect((await decideByLink(env, token, { decision: "approved", version: v1, name: "Ama" }, NOW)).state).toBe("approved");

    await updateCampaign(env, a.id, campaignA, { startsAt: "2026-12-12T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" }, NOW);
    const status = await getApprovalStatus(env, a.id, campaignA, NOW);
    expect(status.state).toBe("changed");
    expect(status.latest?.current).toBe(false);
    await refused(decideByLink(env, token, { decision: "approved", version: v1, name: "Ama" }, NOW), "conflict");

    const v2 = await currentVersion(token);
    expect(v2).not.toBe(v1);
    expect((await decideByLink(env, token, { decision: "approved", version: v2, name: "Ama" }, NOW)).state).toBe("approved");
    expect((await getApprovalStatus(env, a.id, campaignA, NOW)).history).toHaveLength(2);
  });

  it("never publish anything", async () => {
    await updateCampaign(env, a.id, campaignA, { startsAt: "2026-12-12T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" }, NOW);
    const { token } = await createApprovalLink(env, a.id, campaignA, NOW);
    await decideByLink(env, token, { decision: "approved", version: await currentVersion(token), name: "Ama" }, NOW);
    expect((await getCampaign(env, a.id, campaignA, NOW)).status).toBe("draft");
  });

  it("are rate limited per link", async () => {
    const { token } = await createApprovalLink(env, a.id, campaignA, NOW);
    const version = await currentVersion(token);
    for (let i = 0; i < APPROVAL_LIMITS.decisionsPerHour; i++) await decideByLink(env, token, { decision: "approved", version, name: "Ama" }, NOW);
    await refused(decideByLink(env, token, { decision: "approved", version, name: "Ama" }, NOW), "rate_limited");
  });

  it("can come from a signed-in member, named by their email", async () => {
    const client = (await createClient(env, a.id, "Kofi's Bakery", NOW)).id;
    await setSiteClient(env, a.id, siteA, client);
    await env.DB.prepare("INSERT INTO client_members (id, client_id, email, created_at) VALUES ('m1', ?, 'ama@example.com', ?)").bind(client, NOW.toISOString()).run();
    const version = (await getApprovalStatus(env, a.id, campaignA, NOW)).version;
    const s = await decideAsMember(env, "ama@example.com", campaignA, { decision: "approved", version }, NOW);
    expect(s.latest).toMatchObject({ name: "ama@example.com", via: "member", decision: "approved" });
    await refused(decideAsMember(env, "someone@example.com", campaignA, { decision: "approved", version }, NOW), "not_found");
  });
});
