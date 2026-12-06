import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { getPalette, PALETTE_MAX, savePalette } from "../lib/server";
import { makeAccount } from "./helpers";

let a: { id: string };
let b: { id: string };

beforeEach(async () => {
  a = await makeAccount("Agency A");
  b = await makeAccount("Agency B");
});

describe("brand palette", () => {
  it("starts empty and keeps what the account saves", async () => {
    expect(await getPalette(env, a.id)).toEqual([]);
    expect(await savePalette(env, a.id, ["#C62828", "#14532d"])).toEqual(["#c62828", "#14532d"]);
    expect(await getPalette(env, a.id)).toEqual(["#c62828", "#14532d"]);
  });

  it("belongs to one account: another account never sees or changes it", async () => {
    await savePalette(env, a.id, ["#c62828"]);
    await savePalette(env, b.id, ["#0000ff"]);
    expect(await getPalette(env, a.id)).toEqual(["#c62828"]);
    expect(await getPalette(env, b.id)).toEqual(["#0000ff"]);
    await savePalette(env, b.id, []);
    expect(await getPalette(env, a.id)).toEqual(["#c62828"]);
  });

  it("drops repeats, ignoring case", async () => {
    expect(await savePalette(env, a.id, ["#ffffff", "#FFFFFF", "#000"])).toEqual(["#ffffff", "#000"]);
  });

  it("takes only hex colours, and at most eight", async () => {
    for (const bad of [["red"], ["#fff", "url(x)"], "#fff", [1], Array(PALETTE_MAX + 1).fill("#ffffff")]) {
      await expect(savePalette(env, a.id, bad)).rejects.toMatchObject({ code: "invalid" });
    }
    expect(await getPalette(env, a.id)).toEqual([]);
  });

  it("reads a damaged stored value as empty instead of failing", async () => {
    await env.DB.prepare("UPDATE accounts SET palette = 'not json' WHERE id = ?").bind(a.id).run();
    expect(await getPalette(env, a.id)).toEqual([]);
  });

  it("gives an unknown account an empty palette", async () => {
    expect(await getPalette(env, "acc_missing")).toEqual([]);
  });
});
