import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Card, Empty, PageHead, inputClass } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { getPlanner, listSites, NUDGE_DAYS, type PlannerEntry, type PlannedSite } from "../../../lib/server";
import { startHolidayCampaignAction, startHolidayGroupAction } from "../planner-actions";
import { Tip } from "../../../components/Tip";
import { TIPS } from "../../../lib/help/tips";

const DAY = 86_400_000;
const dayName = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long" });
const shortDay = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const monthName = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function inDays(day: number, now: number): string {
  const n = Math.ceil((day - now) / DAY);
  if (n <= 0) return "today";
  return n === 1 ? "tomorrow" : `in ${n} days`;
}

const STATE_WORDS = { live: "live now", scheduled: "scheduled", draft: "draft, not published" } as const;

function SiteLine({ entry, site, showDomain }: { entry: PlannerEntry; site: PlannedSite; showDomain: boolean }) {
  return (
    <li className="a-plan-site" data-covered={site.coverage ? site.coverage.state : "none"}>
      {showDomain && (
        <span className="a-plan-domain">
          {site.domain}
          {site.clientName && <small> for {site.clientName}</small>}
        </span>
      )}
      {site.coverage ? (
        <Link href={`/campaigns/${site.coverage.campaignId}`} className="a-plan-have">
          {site.coverage.themeName}, {STATE_WORDS[site.coverage.state]}
        </Link>
      ) : (
        <span className="a-plan-none">
          <span>Nothing planned</span>
          <ActionForm
            action={startHolidayCampaignAction}
            hidden={{ siteId: site.siteId, holiday: entry.key, day: isoDay(entry.day) }}
            submit="Start a campaign"
            variant="secondary"
            className="a-row-form"
          />
        </span>
      )}
    </li>
  );
}

/** The coming holidays and what each site has for them (Dec 12). */
export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const session = await requireAccount();
  const sites = await listSites(env, session.accountId);
  const wanted = (await searchParams).site;
  const siteId = sites.some((s) => s.id === wanted) ? wanted : undefined;
  const now = new Date();
  const entries = sites.length ? await getPlanner(env, session.accountId, now, { siteId }) : [];
  const soon = entries.filter((e) => e.missing > 0 && e.day - now.getTime() <= NUDGE_DAYS * DAY);
  const months = new Map<string, PlannerEntry[]>();
  for (const e of entries) months.set(monthName(e.day), [...(months.get(monthName(e.day)) ?? []), e]);

  return (
    <>
      <PageHead title="Holiday planner">
        <p className="a-head-note">The next twelve months of holidays, and what each site has for them.</p>
      </PageHead>
      <Tip tip={TIPS.planner} />

      {soon.length > 0 && (
        <div className="a-note a-note-warn" role="status">
          {soon.map((e) => (
            <p key={`${e.key}${e.day}`}>
              {e.name} is {inDays(e.day, now.getTime())} and {e.missing === 1 ? "1 site has" : `${e.missing} sites have`} nothing planned for it.
            </p>
          ))}
        </div>
      )}

      {sites.length === 0 ? (
        <Card>
          <Empty>
            Add a site on the <Link href="/sites">Sites</Link> page, and its holidays show up here.
          </Empty>
        </Card>
      ) : (
        <>
          <form className="a-plan-filter" method="get">
            <label>
              <span>Show</span>
              <select name="site" defaultValue={siteId ?? ""} className={inputClass}>
                <option value="">All sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.domain}
                  </option>
                ))}
              </select>
            </label>
            <button className="a-btn a-btn-secondary">Show</button>
            {siteId && (
              <Link href={`/sites/${siteId}#holidays`} className="a-card-link">
                Choose this site&apos;s holidays
              </Link>
            )}
          </form>

          {entries.length === 0 && (
            <Card>
              <Empty>No holidays in the next twelve months. Choose which holidays a site plans for on its page.</Empty>
            </Card>
          )}

          {[...months].map(([month, list]) => (
            <section key={month} className="a-plan-month" aria-label={month}>
              <h2 className="a-plan-month-name">{month}</h2>
              {list.map((e) => {
                const without = e.sites.filter((s) => !s.coverage);
                return (
                  <article key={`${e.key}${e.day}`} className="a-plan" data-soon={e.missing > 0 && e.day - now.getTime() <= NUDGE_DAYS * DAY ? "" : undefined}>
                    <header className="a-plan-head">
                      <h3>{e.name}</h3>
                      <p>
                        <strong>{dayName(e.day)}</strong>, {inDays(e.day, now.getTime())}
                      </p>
                    </header>
                    <p className="a-plan-rule">
                      {e.expected ? "Expected date: the real day depends on the moon sighting. " : e.moves ? `${e.rule}, so the date changes each year. ` : ""}
                      Suggested run: {shortDay(e.suggested[0])} to {shortDay(e.suggested[1])}, with the {e.name.replace(/ \(.*\)$/, "")} theme.
                    </p>
                    <ul className="a-plan-sites">
                      {e.sites.map((s) => (
                        <SiteLine key={s.siteId} entry={e} site={s} showDomain={!siteId} />
                      ))}
                    </ul>
                    {without.length > 1 && (
                      <ActionForm
                        action={startHolidayGroupAction}
                        hidden={{ holiday: e.key, day: isoDay(e.day) }}
                        submit={`Start on all ${without.length} sites without one`}
                        className="a-row-form a-plan-all"
                      >
                        {without.map((s) => (
                          <input key={s.siteId} type="hidden" name="siteId" value={s.siteId} />
                        ))}
                      </ActionForm>
                    )}
                  </article>
                );
              })}
            </section>
          ))}
          <p className="a-card-help">
            Starting a campaign makes a draft with the suggested dates; nothing goes live until it is published. Each site plans for every holiday until you
            untick some on its page. Holiday dates are worked out in UTC.
          </p>
        </>
      )}
    </>
  );
}
