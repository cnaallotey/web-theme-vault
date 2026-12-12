import type { CSSProperties } from "react";
import type { TryoutTheme } from "../../lib/server/tryout";
import { Flake } from "./Shapes";

/**
 * "Try one on": every built-in holiday as a round sticker. Picking one reloads
 * this page with ?try=<theme>, and the page then runs the real embed script
 * with that theme, exactly as a customer's site would. Plain links, not
 * client navigation: the script runs once per page load and cannot be swapped.
 */

/** Calendar order, from February round to New Year. Themes not listed go last. */
const SEASON = [
  "valentines",
  "ghana-independence",
  "easter",
  "eid",
  "mothers-day",
  "fathers-day",
  "ghana-founders-day",
  "halloween",
  "black-friday",
  "ghana-farmers-day",
  "christmas",
  "new-year",
];
const rank = (slug: string) => (SEASON.includes(slug) ? SEASON.indexOf(slug) : SEASON.length);

export function Tryout({ themes, active, artBase }: { themes: TryoutTheme[]; active: string | null; artBase: string }) {
  const sorted = [...themes].sort((a, b) => rank(a.slug) - rank(b.slug));
  const wearing = sorted.find((t) => t.slug === active);
  return (
    <section id="try" className="s-paper s-try-sec" aria-labelledby="s-try-title">
      <div className="s-sec-head">
        <h2 id="s-try-title" className="s-h2">
          Try one on this page.
        </h2>
        <p className="s-sec-lede">
          Pick a holiday and this page puts it on, run by the same script tag your site would use. Nothing is saved, and only you see it.
        </p>
      </div>
      <ul className="s-try-list">
        {sorted.map((t) => {
          const on = t.slug === active;
          return (
            <li key={t.slug}>
              <a
                href={on ? "/#try" : `/?try=${encodeURIComponent(t.slug)}#try`}
                className="s-try-badge"
                aria-current={on ? "true" : undefined}
                style={{ "--try": t.accent ?? "var(--s-berry)" } as CSSProperties}
              >
                <span className="s-try-disc s-cut" aria-hidden>
                  {t.icon ? <img src={`${artBase}/v1/assets/${t.icon}`} alt="" width={30} height={30} loading="lazy" /> : <Flake size={26} />}
                </span>
                <span className="s-try-name">{t.name}</span>
                {on && <span className="s-try-on s-hand">on this page</span>}
              </a>
            </li>
          );
        })}
      </ul>
      <p className="s-try-note" aria-live="polite">
        {wearing ? (
          <>
            This page is wearing <strong>{wearing.name}</strong>. Scroll around: the banner, effect, colours and ornaments are all the theme.{" "}
            <a href="/#try">Take it off</a>
          </>
        ) : (
          "Each theme is a built-in starting point. On your site you change the words, colours, dates and every picture."
        )}
      </p>
    </section>
  );
}
