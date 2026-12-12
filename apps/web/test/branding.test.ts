import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  brandedFrom,
  brandForApprovalLink,
  brandForClientEmail,
  brandOf,
  clientEmail,
  contactLink,
  createApprovalLink,
  createCampaign,
  createClient,
  createSite,
  deleteUpload,
  getBrandSettings,
  inviteMember,
  listWorkspaces,
  mailBrand,
  requestClientLink,
  saveBrandSettings,
  setSiteClient,
  textOn,
  viewApprovalLink,
  type ClientInvite,
  type MailBrand,
  type Mailer,
} from "../lib/server";
import { NOW, makeAccount } from "./helpers";

/** White label (added Dec 12): how an agency appears to its clients. */

const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const APP = "http://localhost:5173";
let sent: { to: string; invite?: ClientInvite; brand?: MailBrand }[];
const mailer: Mailer = {
  sendSignInLink: async () => {},
  sendClientLink: async (to, _url, invite, brand) => void sent.push({ to, invite, brand }),
  sendTeamInvite: async () => {},
  sendAlert: async () => {},
};

let a: { id: string; name: string; email: string };
let b: { id: string; name: string; email: string };
const rand = () => Math.random().toString(36).slice(2, 8);

async function image(accountId: string, ext = "png") {
  const key = `u/${rand()}${rand()}${rand()}abcd.${ext}`.slice(0, 2 + 20) + `.${ext}`;
  const id = `upl_${rand()}`;
  await env.DB.prepare("INSERT INTO uploads (id, account_id, kind, name, key, content_type, bytes, created_at) VALUES (?, ?, 'image', 'logo', ?, 'image/png', 10, ?)")
    .bind(id, accountId, key, NOW.toISOString())
    .run();
  return { id, key };
}

/** A client of `account` with one site and campaign, and a person invited to it. */
async function clientWithCampaign(account: { id: string }, email: string) {
  const site = await createSite(env, account.id, `brand-${rand()}.example.com`, NOW);
  const client = await createClient(env, account.id, `Client ${rand()}`);
  await setSiteClient(env, account.id, site.id, client.id);
  const campaign = await createCampaign(env, account.id, { siteId: site.id, themeId: "builtin-christmas" }, NOW);
  await inviteMember(env, mailer, account.id, client.id, email, APP, NOW);
  return { site, client, campaign };
}

beforeEach(async () => {
  sent = [];
  a = await makeAccount("Fern & Co");
  b = await makeAccount("Other Agency");
});

describe("brand settings", () => {
  it("start empty, so clients see the account's own name", async () => {
    expect(await getBrandSettings(env, a.id)).toEqual({ accountName: "Fern & Co", name: null, logo: null, colour: null, contact: null, hidePlatform: false });
    expect(await brandOf(env, a.id)).toEqual({ name: "Fern & Co", logo: null, colour: null, contact: null, hidePlatform: false });
  });

  it("save a name, own logo, colour, contact and the choice to hide the platform", async () => {
    const logo = await image(a.id);
    const brand = await saveBrandSettings(env, a.id, { name: "  Fern   Studio ", logo: logo.key, colour: "#1F8A5B", contact: " Hello@Fern.Example ", hidePlatform: true });
    expect(brand).toEqual({ name: "Fern Studio", logo: logo.key, colour: "#1f8a5b", contact: { href: "mailto:hello@fern.example", label: "hello@fern.example" }, hidePlatform: true });
    expect((await getBrandSettings(env, a.id)).contact).toBe("hello@fern.example");
    // Empty again means the defaults.
    expect(await saveBrandSettings(env, a.id, {})).toEqual({ name: "Fern & Co", logo: null, colour: null, contact: null, hidePlatform: false });
  });

  it("refuse unsafe or wrong values", async () => {
    await refused(saveBrandSettings(env, a.id, { name: "x".repeat(61) }), "invalid");
    await refused(saveBrandSettings(env, a.id, { name: '<img src=x onerror="alert(1)">' }), "invalid");
    for (const colour of ["red", "#fff", "#12345g", "#123456; background:url(x)"]) await refused(saveBrandSettings(env, a.id, { colour }), "invalid");
    for (const contact of ["javascript:alert(1)", "http://plain.example", "https://localhost", "not an email", "data:text/html,x"]) {
      await refused(saveBrandSettings(env, a.id, { contact }), "invalid");
    }
    // Control characters become spaces, so a name stays on one line.
    expect((await saveBrandSettings(env, a.id, { name: "Fern\r\nBcc: x@y" })).name).toBe("Fern Bcc: x@y");
  });

  it("take a logo only from the account's own pictures", async () => {
    const theirs = await image(b.id);
    await refused(saveBrandSettings(env, a.id, { logo: theirs.key }), "invalid");
    await refused(saveBrandSettings(env, a.id, { logo: "u/aaaaaaaaaaaaaaaaaaaa.woff2" }), "invalid");
    await refused(saveBrandSettings(env, a.id, { logo: "../../etc/passwd" }), "invalid");
  });

  it("keep a logo in use from being deleted", async () => {
    const logo = await image(a.id);
    await saveBrandSettings(env, a.id, { logo: logo.key });
    await refused(deleteUpload(env, a.id, logo.id), "conflict");
    await saveBrandSettings(env, a.id, {});
    await deleteUpload(env, a.id, logo.id);
  });

  it("only make links of email addresses and https addresses", () => {
    expect(contactLink("https://fern.example/contact")).toEqual({ href: "https://fern.example/contact", label: "fern.example/contact" });
    expect(contactLink("javascript:alert(1)")).toBeNull();
    expect(contactLink(null)).toBeNull();
  });
});

describe("what clients see", () => {
  it("the brand name on approval links and client pages", async () => {
    await saveBrandSettings(env, a.id, { name: "Fern Studio", colour: "#182f86" });
    const email = `ama-${rand()}@client.example`;
    const { campaign } = await clientWithCampaign(a, email);
    const { token } = await createApprovalLink(env, a.id, campaign.id, NOW);
    expect((await viewApprovalLink(env, token, NOW)).agencyName).toBe("Fern Studio");
    expect((await brandForApprovalLink(env, token, NOW))?.name).toBe("Fern Studio");
    expect(await brandForApprovalLink(env, "x".repeat(43), NOW)).toBeNull();
    expect((await listWorkspaces(env, email, NOW)).map((w) => w.agencyName)).toEqual(["Fern Studio"]);
    expect((await brandForClientEmail(env, email))?.colour).toBe("#182f86");
  });

  it("no agency's brand when someone was invited by two agencies", async () => {
    await saveBrandSettings(env, a.id, { name: "Fern Studio" });
    const email = `both-${rand()}@client.example`;
    await clientWithCampaign(a, email);
    expect((await brandForClientEmail(env, email))?.name).toBe("Fern Studio");
    await clientWithCampaign(b, email);
    expect(await brandForClientEmail(env, email)).toBeNull();
  });
});

describe("client emails", () => {
  it("invitations carry the agency's brand", async () => {
    const logo = await image(a.id);
    await saveBrandSettings(env, a.id, { name: "Fern Studio", logo: logo.key, colour: "#ffd23f" });
    const email = `inv-${rand()}@client.example`;
    await clientWithCampaign(a, email);
    const mail = sent.find((m) => m.to === email)!;
    expect(mail.invite?.agency).toBe("Fern Studio");
    expect(mail.brand).toEqual({ name: "Fern Studio", logoUrl: `${env.DELIVERY_ORIGIN}/v1/assets/${logo.key}`, colour: "#ffd23f", hidePlatform: false });
  });

  it("sign-in links are branded only for a single agency's clients", async () => {
    await saveBrandSettings(env, a.id, { name: "Fern Studio" });
    const email = `sig-${rand()}@client.example`;
    await clientWithCampaign(a, email);
    sent = [];
    await requestClientLink(env, mailer, { email, ip: `ip-${rand()}`, appOrigin: APP }, NOW);
    expect(sent[0]?.brand?.name).toBe("Fern Studio");
  });

  it("speak as the agency, escape its name, and leave out the platform when asked", () => {
    const brand: MailBrand = { name: "Fern & <Co>", logoUrl: "https://cdn.example/v1/assets/u/x.png", colour: "#182f86", hidePlatform: false };
    const mail = clientEmail("https://app.example/client/verify?token=abc", { agency: "Fern & <Co>", client: "Kofi" }, brand);
    expect(mail.subject).toBe("Fern & <Co> invited you to see your holiday themes");
    expect(mail.html).toContain("Fern &amp; &lt;Co&gt;");
    expect(mail.html).not.toContain("<Co>");
    expect(mail.html).toContain('src="https://cdn.example/v1/assets/u/x.png"');
    expect(mail.html).toContain("background:#182f86;color:#ffffff");
    expect(mail.text).toContain("sent with themejs");

    const hidden = clientEmail("https://app.example/client/verify?token=abc", undefined, { ...brand, name: "Fern Studio", hidePlatform: true });
    for (const part of [hidden.subject, hidden.text, hidden.html]) expect(part).not.toMatch(/themejs/i);
    // Without a brand, the platform's own email as before.
    expect(clientEmail("https://x.example/v").subject).toBe("Your themejs sign-in link");
  });

  it("send from the agency's name at the platform's address", () => {
    const brand: MailBrand = { name: "Fern Studio", logoUrl: null, colour: null, hidePlatform: false };
    expect(brandedFrom("themejs <signin@themejs.example>", brand)).toBe('"Fern Studio via themejs" <signin@themejs.example>');
    expect(brandedFrom("signin@themejs.example", { ...brand, hidePlatform: true })).toBe('"Fern Studio" <signin@themejs.example>');
    expect(brandedFrom("themejs <signin@themejs.example>", { ...brand, name: 'Evil" <x@evil.example>,\r\nBcc: y' })).toBe('"Evil x@evil.example Bcc y via themejs" <signin@themejs.example>');
    expect(brandedFrom("themejs <signin@themejs.example>", undefined)).toBe("themejs <signin@themejs.example>");
  });

  it("leave out logos email programs cannot show", () => {
    const base = { name: "F", contact: null, colour: null, hidePlatform: false };
    expect(mailBrand({ ...base, logo: "u/aaaaaaaaaaaaaaaaaaaa.svg" }, { DELIVERY_ORIGIN: "https://cdn.example" }).logoUrl).toBeNull();
    expect(mailBrand({ ...base, logo: "u/aaaaaaaaaaaaaaaaaaaa.png" }, {}).logoUrl).toBeNull();
  });

  it("pick text that reads on the brand colour", () => {
    expect(textOn("#182f86")).toBe("#ffffff");
    expect(textOn("#ffd23f")).toBe("#0f1430");
    expect(textOn("#000000")).toBe("#ffffff");
    expect(textOn("#ffffff")).toBe("#0f1430");
  });
});
