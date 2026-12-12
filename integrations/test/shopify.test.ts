import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The Shopify app's files (added Dec 12): the theme embed and the app's settings. */

const root = join(import.meta.dirname, "..", "shopify");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const block = read("extensions/themejs-embed/blocks/themejs.liquid");
const shared = readFileSync(join(import.meta.dirname, "..", "..", "packages", "shared", "src", "site.ts"), "utf8");

describe("the themejs app embed", () => {
  it("is an app embed in the head with one site ID setting", () => {
    const schema = JSON.parse(block.slice(block.indexOf("{% schema %}") + 12, block.indexOf("{% endschema %}")));
    expect(schema.target).toBe("head");
    expect(schema.settings).toEqual([expect.objectContaining({ type: "text", id: "site_id" })]);
  });

  it("adds a classic async script with the escaped site ID, only for an ID of the right form", () => {
    expect(block).toContain('<script async src="https://themejs-cdn.clientra.tech/theme.js" data-site="{{ site_id | escape }}"></script>');
    expect(block).not.toContain("type=\"module\"");
    expect(block).toMatch(/\{%- if ok -%\}\s*<script/);
    // The same rule as the shared site ID check: 8 to 64 of A-Z, a-z, 0-9, _ and -.
    expect(shared).toContain("const SITE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;");
    expect(block).toContain("site_id.size < 8 or site_id.size > 64");
    expect(block).toContain("'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'");
  });
});

describe("the app's settings", () => {
  const toml = read("shopify.app.toml");
  it("ask for no access scopes and subscribe to the privacy webhooks", () => {
    expect(toml).toMatch(/scopes = ""/);
    expect(toml).toContain('compliance_topics = ["customers/data_request", "customers/redact", "shop/redact"]');
    expect(toml).toContain('uri = "https://themejs.clientra.tech/api/shopify/webhooks"');
    expect(toml).toContain('application_url = "https://themejs.clientra.tech/shopify"');
  });
  it("say clearly the client ID is a placeholder", () => {
    expect(toml).toContain('client_id = "SHOPIFY_CLIENT_ID_PLACEHOLDER"');
  });
});
