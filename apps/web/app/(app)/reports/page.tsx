import { env } from "cloudflare:workers";
import Link from "next/link";
import { num, ReportTotals } from "../../../components/CampaignReport";
import { Card, Empty, PageHead, StateBadge, inputClass } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import {
  AppError,
  bannerClickRate,
  clickRate,
  getAccountReport,
  listClients,
  listSites,
  readReportFilter,
  REPORT_RANGES,
  type AccountReport,
  type ReportFilter,
} from "../../../lib/server";
import { Tip } from "../../../components/Tip";
import { TIPS } from "../../../lib/help/tips";

const DAY = 86_400_000;
const short = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const long = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The address for a filter, for the range links and the download. */
function query(f: Partial<ReportFilter> & { days?: number }): string {
  const q = new URLSearchParams();
  if (f.days) q.set("days", String(f.days));
  else if (f.from && f.to) (q.set("from", f.from), q.set("to", f.to));
  if (f.siteId) q.set("site", f.siteId);
  if (f.clientId) q.set("client", f.clientId);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/**
 * Banner views (or clicks, before views were counted) per day across the
 * range, every day included, so quiet days show as gaps.
 */
function DayChart({ report }: { report: AccountReport }) {
  const { from, to } = report.filter;
  const key = report.totals.banner_view ? "banner_view" : "banner_click";
  const what = key === "banner_view" ? "Banner views" : "Banner clicks";
  const counts = new Map(report.days.map((d) => [d.day, d.counts]));
  const days: { day: string; n: number; clicks: number }[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    days.push({ day, n: counts.get(day)?.[key] ?? 0, clicks: counts.get(day)?.banner_click ?? 0 });
  }
  const top = days.reduce((best, d) => (d.n > best.n ? d : best), days[0]!);
  if (!top.n) return null;
  return (
    <figure className="a-chart">
      <figcaption>
        <strong>{what} per day</strong>
        <span>
          Busiest day: {long(top.day)}, with {num(top.n)} {what.toLowerCase()}
        </span>
      </figcaption>
      <div className="a-chart-bars" role="img" aria-label={`${what} per day from ${long(from)} to ${long(to)}. The busiest day was ${long(top.day)} with ${num(top.n)}.`}>
        {days.map((d) => (
          <span key={d.day} className="a-chart-bar" data-top={d === top ? "" : undefined} style={{ height: `${Math.max(d.n ? 2 : 0, (d.n / top.n) * 100)}%` }} title={`${long(d.day)}: ${num(d.n)} ${what.toLowerCase()}${key === "banner_view" ? `, ${num(d.clicks)} clicks` : ""}`} />
        ))}
      </div>
      <div className="a-chart-axis" aria-hidden="true">
        <span>{short(from)}</span>
        <span>{short(to)}</span>
      </div>
    </figure>
  );
}

/** Results across every campaign (Dec 12): totals, a chart by day, and one row per campaign. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireAccount();
  const now = new Date();
  const params = await searchParams;
  const [sites, clients] = await Promise.all([listSites(env, session.accountId), listClients(env, session.accountId)]);
  let filter = readReportFilter(params, now);
  // A site or client that is not this account's is dropped, like a bad range.
  if (filter.siteId && !sites.some((s) => s.id === filter.siteId)) filter = { ...filter, siteId: undefined };
  if (filter.clientId && !clients.some((c) => c.id === filter.clientId)) filter = { ...filter, clientId: undefined };
  let report: AccountReport;
  try {
    report = await getAccountReport(env, session.accountId, filter, now);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    report = await getAccountReport(env, session.accountId, readReportFilter({}, now), now);
  }
  const preset = typeof params.days === "string" && !params.from ? Number(params.days) : !params.from ? 30 : null;
  const keep = { siteId: filter.siteId, clientId: filter.clientId };

  return (
    <>
      <PageHead title="Reports">
        <p className="a-head-note">
          What visitors did with your campaigns from {long(report.filter.from)} to {long(report.filter.to)}, across every site.
        </p>
      </PageHead>
      <Tip tip={TIPS.reports} />

      <Card>
        <nav className="a-range" aria-label="Range">
          {REPORT_RANGES.map((d) => (
            <Link key={d} href={`/reports${query({ days: d, ...keep })}`} aria-current={preset === d ? "page" : undefined}>
              {d === 365 ? "Last year" : `Last ${d} days`}
            </Link>
          ))}
        </nav>
        <form method="get" className="a-report-filter">
          <label>
            <span>From</span>
            <input type="date" name="from" defaultValue={report.filter.from} max={report.filter.to} className={inputClass} />
          </label>
          <label>
            <span>To</span>
            <input type="date" name="to" defaultValue={report.filter.to} className={inputClass} />
          </label>
          {sites.length > 1 && (
            <label>
              <span>Site</span>
              <select name="site" defaultValue={filter.siteId ?? ""} className={inputClass}>
                <option value="">All sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.domain}
                  </option>
                ))}
              </select>
            </label>
          )}
          {clients.length > 0 && (
            <label>
              <span>Client</span>
              <select name="client" defaultValue={filter.clientId ?? ""} className={inputClass}>
                <option value="">All clients</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="a-btn a-btn-secondary">Show</button>
        </form>
      </Card>

      {report.campaigns.length === 0 ? (
        <Card>
          <Empty>
            Nothing counted in this range. Banner views and clicks, popup views and clicks, and copied codes show here within a minute of happening on a
            published campaign.
          </Empty>
        </Card>
      ) : (
        <>
          <Card title="Totals" aside={<a href={`/reports/export${query(report.filter)}`} className="a-btn a-btn-secondary" download>Download as CSV</a>}>
            <ReportTotals totals={report.totals} />
            <DayChart report={report} />
          </Card>

          <Card title="By campaign">
            <div className="a-table-wrap">
              <table className="a-table a-report-campaigns">
                <caption className="a-muted">
                  {report.campaigns.length === 1 ? "1 campaign" : `${report.campaigns.length} campaigns`} with activity in this range, most banner views first.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Campaign</th>
                    <th scope="col">Status</th>
                    <th scope="col">Banner views (estimated)</th>
                    <th scope="col">Banner clicks</th>
                    <th scope="col">Popup views</th>
                    <th scope="col">Popup clicks</th>
                    <th scope="col">Codes copied</th>
                  </tr>
                </thead>
                <tbody>
                  {report.campaigns.map((r) => {
                    const br = bannerClickRate(r.counts);
                    const pr = clickRate(r.counts);
                    return (
                      <tr key={r.campaignId}>
                        <th scope="row">
                          <Link href={`/campaigns/${r.campaignId}`}>{r.themeName}</Link>
                          <small>
                            {r.domain}
                            {r.clientName && ` for ${r.clientName}`}
                          </small>
                        </th>
                        <td>
                          <StateBadge state={r.state} />
                        </td>
                        <td>{num(r.counts.banner_view)}</td>
                        <td>
                          {num(r.counts.banner_click)}
                          {br && <small>{br}</small>}
                        </td>
                        <td>{num(r.counts.popup_view)}</td>
                        <td>
                          {num(r.counts.popup_click)}
                          {pr && <small>{pr}</small>}
                        </td>
                        <td>{num(r.counts.promo_copy)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
      <p className="a-card-help">
        Counted per UTC day. Each kind is counted once per page view, only on the site&apos;s own domain, and nothing about your visitors is stored. Banner
        views are counted from 12 December 2026, so click rates show only where there are views. Very busy sites can lose some views: past 1,200 a minute
        (placeholder) they are dropped.
      </p>
    </>
  );
}
