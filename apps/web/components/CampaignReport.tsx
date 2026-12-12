import { bannerClickRate, clickRate, EVENT_LABELS, type CampaignReport as Report, type Counts } from "../lib/server";

/** The Results card on a campaign page, and the totals on the Reports page: totals, then one row per day with any events. */

const KEYS: (keyof Counts)[] = ["banner_view", "banner_click", "popup_view", "popup_click", "promo_copy"];

export const num = (n: number) => n.toLocaleString("en-GB");
const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The five totals, with the click rates under the clicks. */
export function ReportTotals({ totals }: { totals: Counts }) {
  const rates: Partial<Record<keyof Counts, string | null>> = { banner_click: bannerClickRate(totals), popup_click: clickRate(totals) };
  return (
    <dl className="a-report-totals">
      {KEYS.map((key) => (
        <div key={key} className="a-report-total">
          <dt>{EVENT_LABELS[key]}</dt>
          <dd>{num(totals[key])}</dd>
          {rates[key] && <dd className="a-report-rate">{rates[key]} of {key === "banner_click" ? "banner" : "popup"} views</dd>}
        </div>
      ))}
    </dl>
  );
}

/** One row per day, newest first. */
export function ReportDays({ days, caption }: { days: Report["days"]; caption: string }) {
  return (
    <div className="a-table-wrap">
      <table className="a-table a-report-days">
        <caption className="a-muted">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            {KEYS.map((key) => (
              <th key={key} scope="col">
                {EVENT_LABELS[key]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map(({ day, counts }) => (
            <tr key={day}>
              <th scope="row">{dayLabel(day)}</th>
              {KEYS.map((key) => (
                <td key={key}>{num(counts[key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** `campaignId` adds the CSV download, on the agency's campaign page only (the export route is for the team). */
export function CampaignReport({ report, campaignId }: { report: Report; campaignId?: string }) {
  if (!report.days.length) {
    return (
      <p className="a-muted a-report-none">
        Nothing counted yet. Banner views, banner clicks, popup views, popup button clicks and copied codes show here within a minute of happening. Preview
        links and the landing page try-outs never count, and nothing about your visitors is stored.
      </p>
    );
  }
  return (
    <>
      <ReportTotals totals={report.totals} />
      <ReportDays days={report.days} caption="By day, in UTC. Only days with activity are listed. Banner views are counted from 12 December 2026." />
      {campaignId && (
        <p className="a-report-actions">
          <a href={`/reports/export?campaign=${encodeURIComponent(campaignId)}`} className="a-btn a-btn-secondary" download>
            Download as CSV
          </a>
        </p>
      )}
    </>
  );
}
