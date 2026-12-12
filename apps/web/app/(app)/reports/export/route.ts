import { env } from "cloudflare:workers";
import { currentAccount } from "../../../../lib/next/session";
import { AppError, accountReportCsv, campaignReportCsv, csvFileName, getAccountReport, getCampaign, getCampaignReport, readReportFilter } from "../../../../lib/server";

/**
 * Report downloads as CSV (Dec 12): `?campaign=<id>` for one campaign's days,
 * or the Reports page's own filters for every campaign. Signed in only, and
 * only the account's own campaigns, sites and clients: anything else is 404.
 * Reading needs no role beyond being on the team, like the Reports page.
 */
export async function GET(request: Request): Promise<Response> {
  const session = await currentAccount();
  if (!session) return new Response(null, { status: 303, headers: { Location: "/signin" } });
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const now = new Date();
  try {
    let body: string;
    let name: string;
    if (q.campaign) {
      const campaign = await getCampaign(env, session.accountId, q.campaign, now);
      body = campaignReportCsv(await getCampaignReport(env, session.accountId, campaign.id, Number.MAX_SAFE_INTEGER));
      name = csvFileName("report", campaign.id);
    } else {
      const filter = readReportFilter(q, now);
      body = accountReportCsv(await getAccountReport(env, session.accountId, filter, now));
      name = csvFileName("report", session.accountName, filter.from, "to", filter.to);
    }
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "invalid")) return new Response("Not found", { status: 404 });
    throw e;
  }
}
