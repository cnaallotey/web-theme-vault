"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CAMPAIGNS, PLANNER_RANGE } from "./content";

type CampaignId = (typeof CAMPAIGNS)[number]["id"];

const DAY = 864e5;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The coming season: until 8 January we are still in last year's. */
function seasonYear(now: Date): number {
  return now.getMonth() === 0 && now.getDate() <= 8 ? now.getFullYear() - 1 : now.getFullYear();
}

/** "11-27" in a season starting in `year` (January dates fall in the next year). */
function at(md: string, year: number): number {
  const [m, d] = md.split("-").map(Number) as [number, number];
  return Date.UTC(m < 6 ? year + 1 : year, m - 1, d);
}

const fmt = (t: number) => {
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

/**
 * Three example campaigns on a calendar of the season. Switching one off
 * clears its days; the summary under the switches follows along. Days are
 * drawn as bars so the whole season reads at a glance.
 */
export function SeasonPlanner() {
  const [on, setOn] = useState<Record<CampaignId, boolean>>({ "black-friday": true, christmas: true, "new-year": true });
  const [shown, setShown] = useState(false);
  const [today, setToday] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const year = useMemo(() => seasonYear(new Date()), []);

  const ranges = useMemo(() => CAMPAIGNS.map((c) => ({ ...c, start: at(c.from, year), end: at(c.to, year) })), [year]);
  const days = useMemo(() => {
    const from = at(PLANNER_RANGE.from, year);
    const to = at(PLANNER_RANGE.to, year);
    const list: { t: number; campaign: CampaignId | null; month: string | null }[] = [];
    for (let t = from; t <= to; t += DAY) {
      const c = ranges.find((r) => t >= r.start && t <= r.end);
      const d = new Date(t);
      list.push({ t, campaign: c?.id ?? null, month: d.getUTCDate() === 1 || t === from ? MONTHS[d.getUTCMonth()]! : null });
    }
    return list;
  }, [ranges, year]);

  useEffect(() => {
    const n = new Date();
    setToday(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      setShown(true);
      io.disconnect();
    }, { threshold: 0.3 });
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);

  const themed = days.filter((d) => d.campaign && on[d.campaign]).length;
  const next = useMemo(() => {
    if (today === null) return null;
    const events = ranges
      .filter((r) => on[r.id])
      .flatMap((r) => [
        { t: r.start, text: `${r.name} starts` },
        { t: r.end + DAY, text: `${r.name} removes itself` },
      ])
      .filter((e) => e.t > today)
      .sort((a, b) => a.t - b.t);
    return events[0] ?? null;
  }, [ranges, on, today]);
  const todayIndex = today === null ? -1 : days.findIndex((d) => d.t === today);

  return (
    <div className="l-card l-planner" ref={root} data-shown={shown || undefined}>
      <div className="l-planner-side">
        <div className="l-planner-head">
          <span className="l-planner-title">Campaigns</span>
          <span className="l-planner-site">maple-and-co.example</span>
        </div>
        <ul className="l-planner-list">
          {ranges.map((r) => (
            <li key={r.id} className="l-planner-item" data-campaign={r.id} data-on={on[r.id] || undefined}>
              <div>
                <span className="l-planner-name">{r.name}</span>
                <span className="l-planner-dates">
                  {fmt(r.start)} to {fmt(r.end)}
                </span>
                <span className="l-planner-note">{r.note}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on[r.id]}
                aria-label={`${r.name}, ${fmt(r.start)} to ${fmt(r.end)}`}
                className="l-switch"
                onClick={() => setOn((o) => ({ ...o, [r.id]: !o[r.id] }))}
              >
                <span />
              </button>
            </li>
          ))}
        </ul>
        <div className="l-planner-sum">
          <div>
            <span className="l-planner-k">Themed days</span>
            <span className="l-planner-v" aria-live="polite">
              {themed}
            </span>
          </div>
          <div>
            <span className="l-planner-k">Next change</span>
            <span className="l-planner-v l-planner-v-sm" aria-live="polite">
              {next ? (
                <>
                  {fmt(next.t)}
                  <small>{next.text}</small>
                </>
              ) : (
                <>
                  None
                  <small>Switch a campaign on</small>
                </>
              )}
            </span>
          </div>
        </div>
      </div>
      <div className="l-planner-chart">
        <div className="l-planner-chart-head">
          <span className="l-planner-k">Your site, day by day</span>
          <ul className="l-planner-legend" aria-hidden>
            {ranges.map((r) => (
              <li key={r.id} data-campaign={r.id}>
                {r.name}
              </li>
            ))}
            <li data-campaign="plain">Your everyday site</li>
          </ul>
        </div>
        <div className="l-bars" role="img" aria-label={`${themed} themed days between ${fmt(days[0]!.t)} and ${fmt(days[days.length - 1]!.t)}`}>
          {days.map((d, i) => {
            const live = d.campaign !== null && on[d.campaign];
            return (
              <span
                key={d.t}
                className="l-bar"
                data-campaign={live ? d.campaign! : "plain"}
                style={{ ["--i" as string]: i, ["--h" as string]: shown ? (live ? 1 : 0.16) : 0.02 }}
              />
            );
          })}
          {todayIndex >= 0 && (
            <span className="l-bars-today" style={{ ["--i" as string]: todayIndex, ["--n" as string]: days.length }}>
              <span>Today</span>
            </span>
          )}
        </div>
        <div className="l-bars-axis" aria-hidden>
          {days.map((d) => (
            <span key={d.t}>{d.month}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
