import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  accountReportCsv,
  bannerClickRate,
  campaignReportCsv,
  clickRate,
  createCampaign,
  createClient,
  createSite,
  csvCell,
  csvFileName,
  getAccountReport,
  getCampaignReport,
  publishCampaign,
  readReportFilter,
  setSiteClient,
  updateCampaign,
} from "../lib/server";
import { NOW, makeAccount } from "./helpers";

/** Click reports on the campaign page (added Dec 7); banner views, reports across campaigns and CSV exports (Dec 12). */

let a: { id: string };
let b: { id: string };
let campaign: string;

async function stat(day: string, event: string, count: number, id = campaign) {
  await env.DB.prepare("INSERT INTO campaign_stats (campaign_id, day, event, count) VALUES (?, ?, ?, ?)").bind(id, day, event, count).run();
}

beforeEach(async () => {
  a = await makeAccount("Reports A");
  b = await makeAccount("Reports B");
  const site = (await createSite(env, a.id, "reports-a.example.com", NOW)).id;
  campaign = (await createCampaign(env, a.id, { siteId: site, themeId: "builtin-christmas" }, NOW)).id;
  await updateCampaign(env, a.id, campaign, { startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" }, NOW);
  await publishCampaign(env, a.id, campaign, NOW);
});

describe("campaign report", () => {
  it("adds up totals and lists days newest first", async () => {
    await stat("2026-12-09", "banner_click", 3);
    await stat("2026-12-09", "popup_view", 10);
    await stat("2026-12-10", "banner_click", 2);
    await stat("2026-12-10", "popup_click", 4);
    await stat("2026-12-10", "promo_copy", 1);
    const report = await getCampaignReport(env, a.id, campaign);
    expect(report.totals).toEqual({ banner_view: 0, banner_click: 5, popup_view: 10, popup_click: 4, promo_copy: 1 });
    expect(report.days).toEqual([
      { day: "2026-12-10", counts: { banner_view: 0, banner_click: 2, popup_view: 0, popup_click: 4, promo_copy: 1 } },
      { day: "2026-12-09", counts: { banner_view: 0, banner_click: 3, popup_view: 10, popup_click: 0, promo_copy: 0 } },
    ]);
    expect(clickRate(report.totals)).toBe("40%");
  });

  it("is empty before anything is counted", async () => {
    const report = await getCampaignReport(env, a.id, campaign);
    expect(report).toEqual({ totals: { banner_view: 0, banner_click: 0, popup_view: 0, popup_click: 0, promo_copy: 0 }, days: [] });
    expect(clickRate(report.totals)).toBeNull();
  });

  it("hides another account's report as not found", async () => {
    await stat("2026-12-10", "banner_click", 7);
    await expect(getCampaignReport(env, b.id, campaign)).rejects.toMatchObject({ code: "not_found" });
  });

  it("goes when the campaign is deleted", async () => {
    await stat("2026-12-10", "banner_click", 7);
    await env.DB.prepare("DELETE FROM campaigns WHERE id = ?").bind(campaign).run();
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM campaign_stats WHERE campaign_id = ?").bind(campaign).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});

describe("banner views", () => {
  it("give a banner click rate, but not before there are views or with more clicks than views", async () => {
    await stat("2026-12-12", "banner_view", 400);
    await stat("2026-12-12", "banner_click", 10);
    const report = await getCampaignReport(env, a.id, campaign);
    expect(report.totals.banner_view).toBe(400);
    expect(bannerClickRate(report.totals)).toBe("2.5%");
    expect(bannerClickRate({ ...report.totals, banner_view: 0 })).toBeNull();
    expect(bannerClickRate({ ...report.totals, banner_view: 5 })).toBeNull();
  });
});

describe("reports across campaigns", () => {
  const NOW_12 = new Date("2026-12-12T15:00:00Z");
  let site2: string;
  let other: string;

  beforeEach(async () => {
    site2 = (await createSite(env, a.id, `reports-b-${Math.random().toString(36).slice(2, 7)}.example.com`, NOW)).id;
    other = (await createCampaign(env, a.id, { siteId: site2, themeId: "builtin-new-year" }, NOW)).id;
  });

  it("add up every campaign in the range, per campaign and per day", async () => {
    await stat("2026-12-12", "banner_view", 100);
    await stat("2026-12-12", "banner_click", 4);
    await stat("2026-12-11", "banner_view", 300, other);
    await stat("2026-11-01", "banner_view", 999); // outside the last 30 days
    const report = await getAccountReport(env, a.id, readReportFilter({}, NOW_12), NOW_12);
    expect(report.filter).toEqual({ from: "2026-11-13", to: "2026-12-12" });
    expect(report.totals.banner_view).toBe(400);
    expect(report.campaigns.map((r) => [r.campaignId, r.counts.banner_view])).toEqual([
      [other, 300],
      [campaign, 100],
    ]);
    expect(report.campaigns[1]).toMatchObject({ domain: "reports-a.example.com", themeName: "Christmas", state: "live", clientName: null });
    expect(report.days.map((d) => d.day)).toEqual(["2026-12-12", "2026-12-11"]);
  });

  it("filter by site and by client, and refuse another account's site or client", async () => {
    await stat("2026-12-12", "banner_view", 100);
    await stat("2026-12-12", "banner_view", 300, other);
    const filter = readReportFilter({ days: "7" }, NOW_12);
    expect((await getAccountReport(env, a.id, { ...filter, siteId: site2 }, NOW_12)).totals.banner_view).toBe(300);
    const client = await createClient(env, a.id, `Kofi ${Math.random()}`);
    await setSiteClient(env, a.id, site2, client.id);
    const byClient = await getAccountReport(env, a.id, { ...filter, clientId: client.id }, NOW_12);
    expect(byClient.campaigns.map((r) => [r.campaignId, r.clientName])).toEqual([[other, client.name]]);
    await expect(getAccountReport(env, b.id, { ...filter, siteId: site2 }, NOW_12)).rejects.toMatchObject({ code: "not_found" });
    await expect(getAccountReport(env, b.id, { ...filter, clientId: client.id }, NOW_12)).rejects.toMatchObject({ code: "not_found" });
  });

  it("never include another account's counts", async () => {
    await stat("2026-12-12", "banner_view", 100);
    const report = await getAccountReport(env, b.id, readReportFilter({}, NOW_12), NOW_12);
    expect(report.campaigns.map((r) => r.campaignId)).not.toContain(campaign);
    expect(report.totals.banner_view).toBe(0);
  });

  it("read the range from the address, falling back to the last 30 days and cutting long ranges", () => {
    expect(readReportFilter({ days: "7" }, NOW_12)).toEqual({ from: "2026-12-06", to: "2026-12-12" });
    expect(readReportFilter({ days: "8" }, NOW_12)).toEqual({ from: "2026-11-13", to: "2026-12-12" });
    expect(readReportFilter({ from: "2026-12-01", to: "2026-12-05", site: "s1" }, NOW_12)).toEqual({ from: "2026-12-01", to: "2026-12-05", siteId: "s1" });
    expect(readReportFilter({ from: "2026-12-05", to: "2026-12-01" }, NOW_12).from).toBe("2026-11-13");
    expect(readReportFilter({ from: "2026-02-30", to: "2026-03-01" }, NOW_12).from).toBe("2026-11-13");
    expect(readReportFilter({ from: "2020-01-01", to: "2026-12-12" }, NOW_12)).toEqual({ from: "2025-12-12", to: "2026-12-12" });
    expect(readReportFilter({ from: ["2026-12-01"], to: "2026-12-05" }, NOW_12).from).toBe("2026-11-13");
  });

  it("refuse a broken range", async () => {
    await expect(getAccountReport(env, a.id, { from: "2026-12-05", to: "2026-12-01" }, NOW_12)).rejects.toMatchObject({ code: "invalid" });
    await expect(getAccountReport(env, a.id, { from: "x' OR 1=1 --", to: "2026-12-01" }, NOW_12)).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("CSV exports", () => {
  it("quote every cell and defuse spreadsheet formulas", () => {
    expect(csvCell('Kofi\'s "Bakery", Accra')).toBe('"Kofi\'s ""Bakery"", Accra"');
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe('"\'=HYPERLINK(""http://evil"")"');
    for (const bad of ["+1", "-1", "@SUM(A1)", "\tx", "\rx"]) expect(csvCell(bad).startsWith(`"'`)).toBe(true);
    expect(csvCell(12)).toBe("12");
    expect(csvCell(null)).toBe('""');
    expect(csvFileName("report", "Fern & Co", "2026-12-01", "to", "2026-12-12")).toBe("report-fern-co-2026-12-01-to-2026-12-12.csv");
    expect(csvFileName('"; rm -rf /')).toBe("rm-rf.csv");
  });

  it("export one campaign's days with a total, and every campaign with its rates", async () => {
    await stat("2026-12-12", "banner_view", 200);
    await stat("2026-12-12", "banner_click", 5);
    const one = campaignReportCsv(await getCampaignReport(env, a.id, campaign));
    expect(one.startsWith("\uFEFF")).toBe(true);
    expect(one.split("\r\n").slice(0, 3)).toEqual([
      '\uFEFF"Day (UTC)","Banner views (estimated)","Banner clicks","Popup views (estimated)","Popup button clicks","Codes copied"',
      '"2026-12-12",200,5,0,0,0',
      '"Total",200,5,0,0,0',
    ]);
    const now = new Date("2026-12-12T15:00:00Z");
    const all = accountReportCsv(await getAccountReport(env, a.id, readReportFilter({ days: "7" }, now), now));
    const row = all.split("\r\n").find((l) => l.includes(campaign))!;
    expect(row).toContain('"reports-a.example.com"');
    expect(row).toContain('"2.5%"');
  });
});

