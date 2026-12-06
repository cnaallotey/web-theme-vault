import Link from "next/link";
import { AGENCY_POINTS, FAQ, PLATFORM_GUIDES } from "./content";
import { OrnamentShelf } from "./OrnamentShelf";
import { ArrowDot, Flake } from "./Marks";
import { WaitlistForm } from "./WaitlistForm";
import { WinterCanvas } from "./WinterCanvas";

export function Ornaments({ artBase }: { artBase: string }) {
  return (
    <section id="ornaments" className="l-section" aria-labelledby="ornaments-title">
      <div className="l-head l-head-split">
        <h2 id="ornaments-title" className="l-h2">
          Website ornaments: snow on your buttons, a Santa hat on your logo
        </h2>
        <p className="l-sub">
          Ornaments are small holiday pictures that attach to parts of your website: your logo, your main button, every button, product cards,
          product images, headings, the header or the footer. They follow the page as it scrolls and resizes, hide when a menu covers them, and
          never block a click.
        </p>
      </div>
      <div className="l-card l-shelf-card">
        <OrnamentShelf artBase={artBase} />
      </div>
    </section>
  );
}

const SITES = [
  { domain: "northwind-candles.example", seen: "Seen 2 hours ago", theme: "Christmas", dates: "Dec 1 to Dec 26" },
  { domain: "harbour-coffee.example", seen: "Seen 40 minutes ago", theme: "Black Friday", dates: "Nov 27 to Nov 30" },
  { domain: "studio-linen.example", seen: "Seen yesterday", theme: "New Year", dates: "Dec 31 to Jan 2" },
];

export function Agencies() {
  return (
    <section id="agencies" className="l-section l-split" aria-labelledby="agencies-title">
      <div>
        <h2 id="agencies-title" className="l-h2">
          Holiday themes for agencies and freelancers who run client sites
        </h2>
        <dl className="l-points" data-reveal>
          {AGENCY_POINTS.map((p) => (
            <div key={p.name}>
              <dt>{p.name}</dt>
              <dd>{p.body}</dd>
            </div>
          ))}
        </dl>
      </div>
      <figure className="l-card l-sites" aria-label="Example of a dashboard with three client sites">
        <div className="l-sites-head">
          <span>Sites</span>
          <span className="l-sites-count">3 sites</span>
        </div>
        <ul data-reveal>
          {SITES.map((s) => (
            <li key={s.domain}>
              <span className="l-sites-dot" aria-hidden />
              <span className="l-sites-domain">{s.domain}</span>
              <span className="l-sites-seen">{s.seen}</span>
              <span className="l-sites-theme">
                <b>{s.theme}</b> {s.dates}
              </span>
            </li>
          ))}
        </ul>
        <figcaption>Example sites. Each one has its own campaigns and dates.</figcaption>
      </figure>
    </section>
  );
}

export function Guides() {
  return (
    <section className="l-section" aria-labelledby="guides-title">
      <div className="l-head l-head-center">
        <h2 id="guides-title" className="l-h2">
          Holiday website themes for Shopify, WordPress, Webflow and more
        </h2>
      </div>
      <div className="l-guides" data-reveal>
        {PLATFORM_GUIDES.map((g) => (
          <div key={g.name} className="l-guide">
            <h3 className="l-h3">{g.name}</h3>
            <p>{g.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Faq() {
  return (
    <section id="faq" className="l-section l-faq" aria-labelledby="faq-title">
      <div className="l-faq-side">
        <h2 id="faq-title" className="l-h2">
          Questions about holiday website themes
        </h2>
        <p className="l-sub">Still deciding? Join the waitlist and ask us anything when we write.</p>
        <a href="#join" className="l-textlink">
          Join the waitlist
        </a>
        <WinterCanvas kind="island" className="l-faq-gl" />
      </div>
      <div className="l-faq-list">
        {FAQ.map((f) => (
          <details key={f.q} className="l-faq-item">
            <summary>
              <h3 className="l-faq-q">{f.q}</h3>
              <span className="l-faq-plus" aria-hidden />
            </summary>
            <p className="l-faq-a">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** The night section: the last call to join, the footer links and a giant wordmark in the snow. */
export function Closing({ artBase }: { artBase: string }) {
  return (
    <footer className="l-night">
      <section id="join" className="l-join" aria-labelledby="join-title">
        <h2 id="join-title" className="l-h2">
          Get your website ready for the holidays
        </h2>
        <div className="l-join-side">
          <p>Join the waitlist and we&apos;ll tell you the moment themejs opens, in time to plan your next seasonal campaign.</p>
          <WaitlistForm artBase={artBase} tone="dark" />
        </div>
      </section>
      <div className="l-foot">
        <div className="l-foot-brand">
          <span className="l-wordmark">
            <Flake />
            <span>themejs</span>
          </span>
          <p>Seasonal and holiday themes for any website.</p>
        </div>
        <nav aria-label="Footer" className="l-foot-nav">
          <a href="#how">How it works</a>
          <a href="#ornaments">Ornaments</a>
          <a href="#agencies">For agencies</a>
          <a href="#faq">FAQ</a>
          <Link href="/signin">Sign in</Link>
        </nav>
        <a href="#main" className="l-foot-top">
          Back to top
          <ArrowDot tone="light" />
        </a>
      </div>
      <div className="l-giant" aria-hidden>
        <span className="l-giant-word">themejs</span>
        <WinterCanvas kind="footer" className="l-giant-gl" />
      </div>
    </footer>
  );
}
