import { env } from "cloudflare:test";
import { UPLOAD_LIMITS, defaultOrnament, type ThemeDocument } from "@theme/shared";
import { beforeEach, describe, expect, it } from "vitest";
import {
  copyTheme,
  createCampaign,
  createSite,
  createUpload,
  deleteUpload,
  listUploads,
  updateCampaign,
  updateTheme,
  uploadKeysIn,
} from "../lib/server";
import { NOW, makeAccount } from "./helpers";

/** The account's own pictures and fonts (added Dec 7). */

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const WOFF2 = new TextEncoder().encode("wOF2 a font");
const png = (name = "Logo.png") => ({ name, bytes: PNG });

let a: { id: string };
let b: { id: string };

beforeEach(async () => {
  a = await makeAccount("Files A");
  b = await makeAccount("Files B");
});

const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const objects = async () => (await env.ARTWORK.list({ prefix: "u/" })).objects.map((o) => o.key);

describe("uploading", () => {
  it("stores the file under a random lower-case name with the type from its contents", async () => {
    const u = await createUpload(env, a.id, { name: "Holiday logo.svg", bytes: PNG }, NOW);
    expect(u).toMatchObject({ kind: "image", name: "Holiday logo", bytes: PNG.length, createdAt: NOW.toISOString() });
    expect(u.key).toMatch(/^u\/[a-z0-9]{20}\.png$/);
    const obj = await env.ARTWORK.get(u.key);
    expect(obj?.httpMetadata?.contentType).toBe("image/png");
    expect(new Uint8Array(await obj!.arrayBuffer())).toEqual(PNG);

    const f = await createUpload(env, a.id, { name: "Brand.woff2", bytes: WOFF2 }, NOW);
    expect(f).toMatchObject({ kind: "font" });
    expect(f.key).toMatch(/\.woff2$/);
  });

  it("refuses empty files, files that are not pictures or fonts, and files over the limit", async () => {
    const before = await objects();
    await refused(createUpload(env, a.id, { name: "x.png", bytes: new Uint8Array() }), "invalid");
    await refused(createUpload(env, a.id, { name: "x.png", bytes: new TextEncoder().encode("<html><script>") }), "invalid");
    const big = new Uint8Array(UPLOAD_LIMITS.imageBytes + 1);
    big.set(PNG);
    await refused(createUpload(env, a.id, { name: "big.png", bytes: big }), "invalid");
    expect(await objects()).toEqual(before);
    expect(await listUploads(env, a.id)).toEqual([]);
  });

  it("keeps to the file count and total size per account, and removes the stored file when over", async () => {
    const stmt = env.DB.prepare("INSERT INTO uploads (id, account_id, kind, name, key, content_type, bytes, created_at) VALUES (?, ?, 'image', 'x', ?, 'image/png', ?, ?)");
    await env.DB.batch(
      Array.from({ length: UPLOAD_LIMITS.perAccount }, (_, i) => stmt.bind(`f${i}${a.id}`, a.id, `u/fill${i}${a.id.toLowerCase().replace(/[^a-z0-9]/g, "")}.png`, 10, NOW.toISOString())),
    );
    const before = await objects();
    await refused(createUpload(env, a.id, png()), "invalid");
    expect(await objects()).toEqual(before);

    // Another account has its own allowance.
    await env.DB.prepare("INSERT INTO uploads (id, account_id, kind, name, key, content_type, bytes, created_at) VALUES ('big', ?, 'font', 'x', 'u/bigfillbigfill.woff2', 'font/woff2', ?, ?)")
      .bind(b.id, UPLOAD_LIMITS.accountBytes - 4, NOW.toISOString())
      .run();
    await refused(createUpload(env, b.id, png()), "invalid");
    await env.DB.prepare("UPDATE uploads SET bytes = ? WHERE id = 'big'").bind(UPLOAD_LIMITS.accountBytes - PNG.length).run();
    await expect(createUpload(env, b.id, png())).resolves.toMatchObject({ kind: "image" });
  });

  it("lists only the account's own files", async () => {
    const mine = await createUpload(env, a.id, png());
    await createUpload(env, b.id, png());
    expect((await listUploads(env, a.id)).map((u) => u.id)).toEqual([mine.id]);
  });
});

describe("using files", () => {
  it("finds every file a design uses", () => {
    const doc: ThemeDocument = {
      banner: { text: "x", position: "top", background: "#000000", color: "#ffffff", icon: "u/aaaaaaaaaa.png", font: "u/bbbbbbbbbb.woff2" },
      popup: { title: "t", text: "b", trigger: "time", position: "center", background: "#ffffff", color: "#000000", icon: "placeholder/christmas/star.svg" },
      ornaments: [{ ...defaultOrnament("picture"), image: "u/cccccccccc.svg" }, defaultOrnament("snow-pile")],
      elements: [{ target: "headings", style: { font: "u/dddddddddd.ttf" } }],
      logo: { image: "u/aaaaaaaaaa.png" },
    };
    expect(uploadKeysIn(doc).sort()).toEqual(["u/aaaaaaaaaa.png", "u/bbbbbbbbbb.woff2", "u/cccccccccc.svg", "u/dddddddddd.ttf"]);
  });

  it("lets an account save a theme or campaign with its own files, never another account's", async () => {
    const pic = await createUpload(env, a.id, png());
    const font = await createUpload(env, a.id, { name: "f.woff2", bytes: WOFF2 });
    const doc = { logo: { image: pic.key }, elements: [{ target: "headings", style: { font: font.key } }] };

    const themeA = (await copyTheme(env, a.id, "builtin-christmas", "Mine", NOW)).id;
    await expect(updateTheme(env, a.id, themeA, { document: doc }, NOW)).resolves.toMatchObject({ document: { logo: { image: pic.key } } });

    const themeB = (await copyTheme(env, b.id, "builtin-christmas", "Theirs", NOW)).id;
    await refused(updateTheme(env, b.id, themeB, { document: doc }, NOW), "invalid");
    await refused(updateTheme(env, b.id, themeB, { document: { logo: { image: "u/neveruploaded1.png" } } }, NOW), "invalid");

    const siteB = (await createSite(env, b.id, "files-b.example.com", NOW)).id;
    const campaignB = (await createCampaign(env, b.id, { siteId: siteB, themeId: "builtin-christmas" }, NOW)).id;
    await refused(updateCampaign(env, b.id, campaignB, { settings: doc }, NOW), "invalid");

    const siteA = (await createSite(env, a.id, "files-a.example.com", NOW)).id;
    const campaignA = (await createCampaign(env, a.id, { siteId: siteA, themeId: "builtin-christmas" }, NOW)).id;
    await expect(updateCampaign(env, a.id, campaignA, { settings: doc }, NOW)).resolves.toMatchObject({ settings: { logo: { image: pic.key } } });
  });
});

describe("deleting", () => {
  it("removes the row and the stored file", async () => {
    const u = await createUpload(env, a.id, png());
    await deleteUpload(env, a.id, u.id);
    expect(await listUploads(env, a.id)).toEqual([]);
    expect(await env.ARTWORK.get(u.key)).toBeNull();
  });

  it("is not found for another account's file", async () => {
    const u = await createUpload(env, a.id, png());
    await refused(deleteUpload(env, b.id, u.id), "not_found");
    expect(await env.ARTWORK.get(u.key)).not.toBeNull();
  });

  it("is refused while a theme or campaign uses the file", async () => {
    const u = await createUpload(env, a.id, png());
    const theme = (await copyTheme(env, a.id, "builtin-christmas", "Mine", NOW)).id;
    await updateTheme(env, a.id, theme, { document: { logo: { image: u.key } } }, NOW);
    await refused(deleteUpload(env, a.id, u.id), "conflict");

    await updateTheme(env, a.id, theme, { document: {} }, NOW);
    const site = (await createSite(env, a.id, "del-a.example.com", NOW)).id;
    const campaign = (await createCampaign(env, a.id, { siteId: site, themeId: "builtin-christmas" }, NOW)).id;
    await updateCampaign(env, a.id, campaign, { settings: { ornaments: [{ ...defaultOrnament("picture"), image: u.key }] } }, NOW);
    await refused(deleteUpload(env, a.id, u.id), "conflict");

    await updateCampaign(env, a.id, campaign, { settings: {} }, NOW);
    await deleteUpload(env, a.id, u.id);
    expect(await env.ARTWORK.get(u.key)).toBeNull();
  });
});
