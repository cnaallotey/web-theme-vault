import { env } from "cloudflare:workers";
import { currentClient } from "../../../../../../lib/next/session";
import { AppError, campaignReportCsv, csvFileName, getClientCampaign } from "../../../../../../lib/server";

/**
 * A client's download of one campaign's report as CSV (Dec 13). Signed-in
 * client people only, and only campaigns on their own client's sites: anything
 * else is 404, the same as the campaign page.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ campaignId: string }> }): Promise<Response> {
  const session = await currentClient();
  if (!session) return new Response(null, { status: 303, headers: { Location: "/client/signin" } });
  const { campaignId } = await params;
  try {
    const c = await getClientCampaign(env, session.email, campaignId);
    return new Response(campaignReportCsv(c.report), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${csvFileName("report", c.domain, c.themeName)}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "invalid")) return new Response("Not found", { status: 404 });
    throw e;
  }
}
