import { describe, expect, it } from "vitest";
import { GET as appPage } from "../app/shopify/route";
import { POST as webhook } from "../app/api/shopify/webhooks/route";
import { isShopDomain, signShopifyQuery, signShopifyWebhook, themeEditorLink, verifyShopifyQuery, verifyShopifyWebhook } from "../lib/server";

/** The Shopify app (added Dec 12): Shopify's signatures are checked before anything is shown or acknowledged. */

const SECRET = "test-shopify-secret"; // as in vitest.config.ts
const SHOP = "kofi-bakery.myshopify.com";

describe("Shopify signatures", () => {
  it("accept a query signed with the app's secret, and nothing changed or unsigned", async () => {
    const q = new URLSearchParams(await signShopifyQuery({ shop: SHOP, timestamp: "1797000000", host: "YWRtaW4", embedded: "1" }, SECRET));
    expect(await verifyShopifyQuery(q, SECRET)).toBe(true);
    expect(await verifyShopifyQuery(q, "another-secret")).toBe(false);
    const changed = new URLSearchParams(q);
    changed.set("shop", "evil.myshopify.com");
    expect(await verifyShopifyQuery(changed, SECRET)).toBe(false);
    const unsigned = new URLSearchParams(q);
    unsigned.delete("hmac");
    expect(await verifyShopifyQuery(unsigned, SECRET)).toBe(false);
    unsigned.set("hmac", "not-hex");
    expect(await verifyShopifyQuery(unsigned, SECRET)).toBe(false);
  });

  it("accept a webhook body signed with the app's secret only", async () => {
    const body = JSON.stringify({ shop_domain: SHOP });
    const sig = await signShopifyWebhook(body, SECRET);
    expect(await verifyShopifyWebhook(body, sig, SECRET)).toBe(true);
    expect(await verifyShopifyWebhook(body + " ", sig, SECRET)).toBe(false);
    expect(await verifyShopifyWebhook(body, null, SECRET)).toBe(false);
    expect(await verifyShopifyWebhook(body, "%%%", SECRET)).toBe(false);
  });

  it("take only myshopify.com shop domains", () => {
    expect(isShopDomain(SHOP)).toBe(true);
    for (const bad of ["evil.com", "kofi.myshopify.com.evil.com", "KOFI.myshopify.com", "a/b.myshopify.com", "", null]) expect(isShopDomain(bad)).toBe(false);
    expect(themeEditorLink(SHOP, "abc 123")).toBe(`https://${SHOP}/admin/themes/current/editor?context=apps&activateAppId=abc%20123/themejs`);
  });
});

describe("the app's page in Shopify admin", () => {
  it("shows the steps only when Shopify opened it, framed only by that shop", async () => {
    const res = await appPage(new Request(`https://app.example.test/shopify?${await signShopifyQuery({ shop: SHOP, timestamp: "1797000000" }, SECRET)}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toBe(`frame-ancestors https://${SHOP} https://admin.shopify.com`);
    const html = await res.text();
    expect(html).toContain("activateAppId=test-shopify-key/themejs");
    expect(html).toContain('<meta name="shopify-api-key" content="test-shopify-key">');
    expect(html).toContain("https://app.example.test/help/install");
  });

  it("refuses unsigned or forged requests", async () => {
    expect((await appPage(new Request(`https://app.example.test/shopify?shop=${SHOP}`))).status).toBe(401);
    const forged = await signShopifyQuery({ shop: "x.myshopify.com", timestamp: "1" }, "wrong");
    expect((await appPage(new Request(`https://app.example.test/shopify?${forged}`))).status).toBe(401);
    const badShop = await signShopifyQuery({ shop: 'x.myshopify.com"><script>', timestamp: "1" }, SECRET);
    expect((await appPage(new Request(`https://app.example.test/shopify?${badShop}`))).status).toBe(401);
  });
});

describe("the app's webhooks", () => {
  const post = async (topic: string, body: string, sig?: string) =>
    webhook(
      new Request("https://app.example.test/api/shopify/webhooks", {
        method: "POST",
        body,
        headers: { "x-shopify-topic": topic, "x-shopify-hmac-sha256": sig ?? (await signShopifyWebhook(body, SECRET)) },
      }),
    );

  it("acknowledge the privacy topics and uninstall when signed", async () => {
    for (const topic of ["customers/data_request", "customers/redact", "shop/redact", "app/uninstalled"]) {
      expect((await post(topic, JSON.stringify({ shop_domain: SHOP }))).status, topic).toBe(200);
    }
  });

  it("refuse a bad signature with 401 and an unknown topic with 400", async () => {
    expect((await post("shop/redact", "{}", "bm9wZQ==")).status).toBe(401);
    expect((await post("orders/create", "{}")).status).toBe(400);
  });
});
