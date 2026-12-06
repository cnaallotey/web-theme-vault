import type { CSSProperties } from "react";
import { CAMPAIGNS, FACTS, PLANNER_RANGE, STEPS } from "../landing/content";
import { Art } from "../landing/Art";
import { PeelDemo } from "./Peel";
import { Burst, scallopPath } from "./Shapes";

/** The middle of the page: peeling a theme off, the season calendar, the steps and the facts. */

export function PeelSection({ artBase }: { artBase: string }) {
  return (
    <section className="s-paper s-peel-sec" aria-labelledby="s-peel-title">
      <div className="s-peel-copy">
        <h2 id="s-peel-title" className="s-h2" data-split>
          Peels off clean when the season&apos;s over.
        </h2>
        <p className="s-sec-lede">{STEPS[2]!.body}</p>
        <ul className="s-checks">
          <li>Every campaign has an end date and removes itself.</li>
          <li>Restyled buttons and ornaments go with it.</li>
          <li>Nothing is left behind in your site&apos;s code.</li>
        </ul>
      </div>
      <PeelDemo artBase={artBase} />
    </section>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CAMPAIGN_ART = { "black-friday": "sale-tag", christmas: "holly", "new-year": "party-hat" } as const;

/** Every day of the planner's range, with the campaign live on it, if any. */
function seasonDays() {
  const year = 2026; // Only months and days are shown; any non-leap year gives the same calendar.
  const [fm, fd] = PLANNER_RANGE.from.split("-").map(Number) as [number, number];
  const [tm, td] = PLANNER_RANGE.to.split("-").map(Number) as [number, number];
  const start = Date.UTC(year, fm - 1, fd);
  const end = Date.UTC(tm < fm ? year + 1 : year, tm - 1, td);
  const key = (m: number, d: number) => (m < fm ? 1300 : 0) + m * 100 + d;
  const days: { m: number; d: number; campaign?: (typeof CAMPAIGNS)[number] }[] = [];
  for (let t = start; t <= end; t += 86400000) {
    const dt = new Date(t);
    const m = dt.getUTCMonth() + 1;
    const d = dt.getUTCDate();
    const k = key(m, d);
    const campaign = CAMPAIGNS.find((c) => {
      const [a, b] = c.from.split("-").map(Number) as [number, number];
      const [x, y] = c.to.split("-").map(Number) as [number, number];
      return k >= key(a, b) && k <= key(x, y);
    });
    days.push({ m, d, campaign });
  }
  return days;
}

export function Advent({ artBase }: { artBase: string }) {
  const days = seasonDays();
  return (
    <section id="calendar" className="s-advent-sec" aria-labelledby="s-advent-title">
      <div className="s-sec-head s-sec-head-light">
        <h2 id="s-advent-title" className="s-h2" data-split>
          Plan the whole season in one sitting.
        </h2>
        <p className="s-sec-lede">
          Schedule every campaign in November and each one opens on its day, like doors on a calendar. Behind the closed ones, your site stays exactly as it is.
        </p>
      </div>
      <div className="s-advent" data-advent>
        <ol className="s-doors" aria-label="The season, day by day">
          {days.map(({ m, d, campaign }, i) => (
            <li
              key={i}
              className={`s-door ${campaign ? `s-door-${campaign.id}` : "s-door-plain"}`}
              data-door={campaign ? "open" : "shut"}
              aria-label={`${MONTHS[m - 1]} ${d}: ${campaign ? campaign.name : "your site as normal"}`}
            >
              <span className="s-door-back" aria-hidden>
                {campaign && <Art art={CAMPAIGN_ART[campaign.id]} base={artBase} className="s-door-art" />}
              </span>
              <span className="s-door-front" aria-hidden>
                <b>{d}</b>
                {(d === 1 || i === 0) && <small>{MONTHS[m - 1]}</small>}
              </span>
            </li>
          ))}
        </ol>
        <ul className="s-advent-key">
          {CAMPAIGNS.map((c) => (
            <li key={c.id} className={`s-key s-key-${c.id}`}>
              <span className="s-key-chip" aria-hidden />
              <strong>{c.name}</strong>
              <span>{c.note}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const LABELS = ["Paste one tag", "Pick a theme", "Set the dates"];

/** The three steps, each printed on embossed label-maker tape. */
export function Labels() {
  return (
    <section id="how" className="s-paper s-labels-sec" aria-labelledby="s-how-title">
      <div className="s-sec-head">
        <h2 id="s-how-title" className="s-h2" data-split>
          Three steps, then it runs itself.
        </h2>
      </div>
      <ol className="s-labels">
        {STEPS.map((s, i) => (
          <li key={s.title} className={`s-label-row s-label-${i}`}>
            <div className="s-dymo" data-dymo>
              <span className="s-dymo-n" aria-hidden>
                {i + 1}
              </span>
              <span className="s-dymo-text" data-dymo-text>
                {LABELS[i]}
              </span>
            </div>
            <div className="s-label-copy">
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

const SEALS = [
  { color: "var(--s-butter)", ink: "var(--s-ink)", shape: "burst" },
  { color: "var(--s-pink)", ink: "var(--s-ink)", shape: "scallop" },
  { color: "var(--s-ice)", ink: "var(--s-ink)", shape: "burst" },
  { color: "var(--s-pine)", ink: "#fff", shape: "scallop" },
] as const;

/** The product's numbers, on seals that turn as the page scrolls. */
export function Seals() {
  return (
    <section className="s-seals-sec" aria-labelledby="s-seals-title">
      <h2 id="s-seals-title" className="s-h2 s-h2-center" data-split>
        Small enough to forget it&apos;s there.
      </h2>
      <ul className="s-seals">
        {FACTS.map((f, i) => {
          const seal = SEALS[i % SEALS.length]!;
          const value = (
            <span className="s-seal-value" style={{ color: seal.ink }}>
              <b data-count={f.value}>{f.value}</b>
              {f.unit && <small>{f.unit}</small>}
            </span>
          );
          return (
            <li key={f.title} className="s-seal-item">
              <span className="s-seal s-cut" data-seal={i % 2 ? -1 : 1}>
                {seal.shape === "burst" ? (
                  <Burst n={18} inner={0.86} color={seal.color} className="s-seal-shape" />
                ) : (
                  <svg className="s-seal-shape" viewBox="0 0 100 100" aria-hidden>
                    <path d={scallopPath(16)} fill={seal.color} />
                  </svg>
                )}
              </span>
              <span className="s-seal-face" style={{ "--ink": seal.ink } as CSSProperties}>
                {value}
              </span>
              <h3>{f.title}</h3>
              <p>{f.label}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
