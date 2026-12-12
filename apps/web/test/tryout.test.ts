import { env } from "cloudflare:test";
import { siteConfigKey, validateSiteConfig } from "@theme/shared";
import { describe, expect, it, vi } from "vitest";
import { ensureTryout, listTryoutThemes } from "../lib/server";
import { NOW, makeAccount } from "./helpers";

/** The landing page's "try one on this page" (added Dec 7). */

describe("try-outs", () => {
  it("publish a built-in theme under its own site ID, once", async () => {
    const put = vi.spyOn(env.CONFIG_KV, "put");
    expect(await ensureTryout(env, "halloween")).toBe("tryout-halloween");
    expect(await ensureTryout(env, "halloween")).toBe("tryout-halloween");
    expect(put).toHaveBeenCalledTimes(1);
    put.mockRestore();
    const stored = validateSiteConfig(JSON.parse((await env.CONFIG_KV.get(siteConfigKey("tryout-halloween")))!));
    expect(stored.ok && stored.value.campaigns[0]).toMatchObject({ id: "tryout-halloween", theme: { accent: "#ea580c" } });
  });

  it("refuse anything but a built-in theme, and write nothing for it", async () => {
    const a = await makeAccount("Private Themes Ltd");
    await env.DB.prepare(
      "INSERT INTO themes (id, account_id, name, visibility, default_settings, created_at, updated_at) VALUES ('builtin-mine', ?, 'Mine', 'private', '{}', ?, ?)",
    )
      .bind(a.id, NOW.toISOString(), NOW.toISOString())
      .run();
    const put = vi.spyOn(env.CONFIG_KV, "put");
    for (const slug of ["mine", "no-such-theme", "../christmas", "Christmas", "", undefined, ["christmas"], "x".repeat(41)]) {
      expect(await ensureTryout(env, slug), String(slug)).toBeNull();
    }
    expect(put).not.toHaveBeenCalled();
    put.mockRestore();
  });

  it("list every built-in theme and no account's own", async () => {
    const list = await listTryoutThemes(env);
    expect(list.map((t) => t.slug)).toContain("valentines");
    expect(list.find((t) => t.slug === "eid")).toMatchObject({ name: "Eid", accent: "#0f766e", icon: "placeholder/eid/crescent.svg" });
    expect(list.every((t) => !t.slug.startsWith("thm_"))).toBe(true);
  });

  it("still return the site ID when KV is down, so the page simply shows without the theme", async () => {
    const broken = { ...env, CONFIG_KV: { get: () => Promise.reject(new Error("down")), put: () => Promise.reject(new Error("down")) } as unknown as KVNamespace };
    expect(await ensureTryout(broken, "easter")).toBe("tryout-easter");
  });
});
