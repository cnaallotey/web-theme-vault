import type { CSSProperties } from "react";
import { AGENCY_POINTS, FAQ, PLATFORM_GUIDES } from "../landing/content";
import { PLATFORM_MARKS } from "../landing/platform-marks";
import { MiniSite } from "./MiniSite";
import { Flake } from "./Shapes";

/** The lower page: platforms on a laptop lid, agencies, and the questions as raffle tickets. */

/** Colours and shapes for the platform stickers, so the lid looks collected over years. */
const LID_STYLE = [
  { bg: "#95bf47", fg: "#0f1430", shape: "round", at: [14, 22], rot: -10 },
  { bg: "#21759b", fg: "#fff", shape: "circle", at: [36, 16], rot: 6 },
  { bg: "#7f54b3", fg: "#fff", shape: "pill", at: [62, 20], rot: -4 },
  { bg: "#146ef5", fg: "#fff", shape: "round", at: [86, 26], rot: 9 },
  { bg: "#fff", fg: "#0f1430", shape: "pill", at: [20, 52], rot: 7 },
  { bg: "#ffd23f", fg: "#0f1430", shape: "pill", at: [82, 56], rot: -8 },
  { bg: "#0f1430", fg: "#fff", shape: "circle", at: [12, 82], rot: 12 },
  { bg: "#ff8fb1", fg: "#0f1430", shape: "round", at: [36, 84], rot: -6 },
  { bg: "#fff", fg: "#0f1430", shape: "circle", at: [64, 86], rot: 4 },
  { bg: "#e5383b", fg: "#fff", shape: "pill", at: [88, 84], rot: -12 },
];

export function Laptop({ artBase }: { artBase: string }) {
  return (
    <section className="s-laptop-sec" aria-labelledby="s-laptop-title">
      <div className="s-sec-head s-sec-head-light">
        <h2 id="s-laptop-title" className="s-h2" data-split>
          Sticks to any site that takes a script tag.
        </h2>
        <p className="s-sec-lede">No app and no plugin to install. If your platform lets you add custom code, themejs works there.</p>
      </div>
      <div className="s-laptop-wrap">
        <div className="s-lid" data-lid>
          <span className="s-lid-flake s-cut" aria-hidden>
            <Flake size={34} />
          </span>
          <ul className="s-lid-stickers">
            {PLATFORM_MARKS.map((p, i) => {
              const st = LID_STYLE[i % LID_STYLE.length]!;
              return (
                <li
                  key={p.name}
                  className={`s-lid-sticker s-cut s-shape-${st.shape}`}
                  data-slap
                  style={{ "--bg": st.bg, "--fg": st.fg, left: `${st.at[0]}%`, top: `${st.at[1]}%`, rotate: `${st.rot}deg` } as CSSProperties}
                >
                  <svg viewBox={p.wordmark?.box ?? "0 0 24 24"} style={p.wordmark ? { width: p.wordmark.width, height: "auto" } : undefined} aria-hidden>
                    <path d={p.d} />
                  </svg>
                  {p.wordmark ? <span className="s-sr">{p.name}</span> : <span>{p.name}</span>}
                </li>
              );
            })}
          </ul>
          <figure className="s-polaroid" data-slap>
            <span className="s-tape-bit s-tape-bit-a" aria-hidden />
            <span className="s-tape-bit s-tape-bit-b" aria-hidden />
            <div className="s-polaroid-shot">
              <MiniSite look="christmas" artBase={artBase} ornaments />
            </div>
            <figcaption>a shop on Dec 1, probably</figcaption>
          </figure>
        </div>
        <ul className="s-guides">
          {PLATFORM_GUIDES.map((g) => (
            <li key={g.name}>
              <h3>{g.name}</h3>
              <p>{g.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const CLIENTS = [
  { look: "black-friday", name: "Lumen Coffee", url: "lumencoffee.com" },
  { look: "christmas", name: "Fern & Co", url: "fernandco.shop" },
  { look: "new-year", name: "Bikeshed", url: "bikeshed.co" },
] as const;

export function Agencies({ artBase }: { artBase: string }) {
  return (
    <section id="agencies" className="s-paper s-agency-sec" aria-labelledby="s-agency-title">
      <div className="s-fan" data-fan aria-hidden>
        {CLIENTS.map((c) => (
          <div key={c.url} className="s-fan-card s-cut" data-fan-card>
            <MiniSite look={c.look} artBase={artBase} ornaments name={c.name} url={c.url} />
          </div>
        ))}
      </div>
      <div className="s-agency-copy">
        <h2 id="s-agency-title" className="s-h2" data-split>
          One account, every client&apos;s season.
        </h2>
        <ul className="s-agency-points">
          {AGENCY_POINTS.map((p) => (
            <li key={p.name}>
              <h3>{p.name}</h3>
              <p>{p.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const TICKET_COLORS = ["var(--s-butter)", "var(--s-pink)", "var(--s-ice)", "#c9f0d8"];

export function Tickets() {
  return (
    <section id="faq" className="s-faq-sec" aria-labelledby="s-faq-title">
      <div className="s-sec-head s-sec-head-light">
        <h2 id="s-faq-title" className="s-h2" data-split>
          Take a ticket, ask a question.
        </h2>
      </div>
      <div className="s-tickets">
        {FAQ.map((f, i) => (
          <details key={f.q} className="s-ticket" data-ticket style={{ "--t": TICKET_COLORS[i % TICKET_COLORS.length] } as CSSProperties}>
            <summary>
              <span className="s-ticket-stub" aria-hidden data-stub>
                <small>No.</small>
                {String(i + 1).padStart(3, "0")}
              </span>
              <span className="s-ticket-q">{f.q}</span>
              <span className="s-ticket-mark" aria-hidden />
            </summary>
            <div className="s-ticket-a" data-answer>
              <p>{f.a}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
