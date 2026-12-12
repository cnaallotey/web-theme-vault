import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { handle } from "../src/index";

const get = (path: string) => handle(new Request(`https://cdn.example.com${path}`), env);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';

describe("GET /v1/assets/:key", () => {
  it("serves artwork from R2 with safe headers", async () => {
    await env.ARTWORK.put("placeholder/christmas/star.svg", SVG);
    const res = await get("/v1/assets/placeholder/christmas/star.svg");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(SVG);
    expect(res.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=86400");
  });

  it("takes the content type from the extension, not stored metadata", async () => {
    await env.ARTWORK.put("x/pic.png", "data", { httpMetadata: { contentType: "text/html" } });
    const res = await get("/v1/assets/x/pic.png");
    expect(res.headers.get("Content-Type")).toBe("image/png");
  });

  it("serves owners' uploaded pictures and fonts, with CORS so pages can load fonts", async () => {
    await env.ARTWORK.put("u/k3j2h5g4f6d7s8a9b0c1.png", "png");
    await env.ARTWORK.put("u/a1b2c3d4e5f6a7b8c9d0.woff2", "wOF2");
    const pic = await get("/v1/assets/u/k3j2h5g4f6d7s8a9b0c1.png");
    expect(pic.status).toBe(200);
    expect(pic.headers.get("Content-Type")).toBe("image/png");
    const font = await get("/v1/assets/u/a1b2c3d4e5f6a7b8c9d0.woff2");
    expect(font.status).toBe(200);
    expect(font.headers.get("Content-Type")).toBe("font/woff2");
    expect(font.headers.get("Access-Control-Allow-Origin")).toBe("*");
    // Fonts only under u/, with an upload's name.
    await env.ARTWORK.put("fonts/x.woff2", "wOF2");
    expect((await get("/v1/assets/fonts/x.woff2")).status).toBe(404);
    expect((await get("/v1/assets/u/short.woff2")).status).toBe(404);
  });

  it("returns 404 for missing artwork", async () => {
    expect((await get("/v1/assets/missing/thing.png")).status).toBe(404);
  });

  it("refuses keys that could escape or are not images", async () => {
    await env.ARTWORK.put("secret.txt", "nope");
    for (const bad of ["../secret.txt", "secret.txt", "a/../star.svg", "%2e%2e/star.svg", "STAR.SVG"]) {
      expect((await get(`/v1/assets/${bad}`)).status, bad).toBe(404);
    }
  });
});
