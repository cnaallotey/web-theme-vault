import Link from "next/link";
import { Art } from "./Art";
import { FACTS } from "./content";
import { PLATFORM_MARKS } from "./platform-marks";
import { ThemeDemo } from "./ThemeDemo";
import { WaitlistForm } from "./WaitlistForm";
import { ArrowDot, Flake } from "./Marks";
import { WinterCanvas } from "./WinterCanvas";

export const CDN_HOST = "https://themejs-cdn.clientra.tech";

export function Nav() {
  return (
    <header className="l-nav-wrap">
      <nav className="l-nav" aria-label="Main">
        <Link href="/" className="l-wordmark" aria-label="themejs home">
          <Flake />
          <span>themejs</span>
        </Link>
        <div className="l-nav-links">
          <a href="#how">How it works</a>
          <a href="#ornaments">Ornaments</a>
          <a href="#agencies">For agencies</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className="l-nav-end">
          <Link href="/signin" className="l-nav-signin">
            Sign in
          </Link>
          <a href="#join" className="l-nav-cta">
            Join the waitlist
            <ArrowDot />
          </a>
        </div>
      </nav>
    </header>
  );
}

export function Hero({ artBase }: { artBase: string }) {
  return (
    <section className="l-hero" aria-labelledby="hero-title">
      <WinterCanvas kind="sky" className="l-hero-sky" />
      <div className="l-hero-copy">
        <h1 id="hero-title" className="l-h1" data-headline>
          Holiday themes for any website, with one script tag
        </h1>
        <p className="l-lede" data-hero-after>
          Christmas, New Year and Black Friday themes for Shopify, WordPress and
          every other site: a holiday banner with a countdown, falling snow, a
          Santa hat on your logo and buttons in your sale colours. Set the dates
          once. The theme goes live on time and removes itself when the season
          ends.
        </p>
        <div data-hero-after className="l-hero-form">
          <WaitlistForm artBase={artBase} />
        </div>
      </div>
      <div className="l-hero-band">
        <div className="l-hero-stage" data-hero-after>
          <div className="l-hero-shop" id="hero-shop">
            <ThemeDemo artBase={artBase} />
          </div>
        </div>
        <WinterCanvas kind="hero" anchorId="hero-shop" className="l-hero-gl" />
      </div>
      <div className="l-hero-fade" aria-hidden />
    </section>
  );
}

export function Platforms() {
  return (
    <section className="l-platforms" aria-labelledby="platforms-row">
      <p id="platforms-row" className="l-platforms-lead">
        Works wherever you can paste a script tag
      </p>
      <ul className="l-platforms-row" data-reveal>
        {PLATFORM_MARKS.map((p) => (
          <li
            key={p.name}
            className={p.wordmark ? "l-platform l-platform-word" : "l-platform"}
          >
            <svg
              viewBox={p.wordmark?.box ?? "0 0 24 24"}
              style={p.wordmark && { width: p.wordmark.width }}
              aria-hidden
              focusable="false"
            >
              <path d={p.d} />
            </svg>
            {p.wordmark ? (
              <span className="l-sr">{p.name}</span>
            ) : (
              <span>{p.name}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A small picture inside a sentence. */
function Chip({
  art,
  artBase,
  tint,
}: {
  art: Parameters<typeof Art>[0]["art"];
  artBase: string;
  tint: string;
}) {
  return (
    <span className="l-chip" style={{ background: tint }} aria-hidden>
      <Art art={art} base={artBase} className="l-chip-art" />
    </span>
  );
}

export function Statement({ artBase }: { artBase: string }) {
  return (
    <section className="l-statement" aria-label="What themejs does">
      <p className="l-statement-text" data-highlight>
        themejs{" "}
        <Chip
          art="santa-hat"
          artBase={artBase}
          tint="linear-gradient(160deg,#f6e9e4,#e9d3cc)"
        />{" "}
        dresses your website for Christmas, New Year and Black Friday{" "}
        <Chip
          art="snow-pile"
          artBase={artBase}
          tint="linear-gradient(160deg,#dfe9f1,#c9d8e4)"
        />
        , then takes every banner, snowflake and ornament down{" "}
        <Chip
          art="sale-tag"
          artBase={artBase}
          tint="linear-gradient(160deg,#f5ecd6,#eadbb3)"
        />{" "}
        the moment the season ends.
      </p>
      <ul className="l-facts" data-reveal>
        {FACTS.map((f) => (
          <li key={f.title} className="l-card l-fact">
            <span className="l-fact-title">{f.title}</span>
            <span className="l-fact-n">
              <b data-count={f.value}>{f.value}</b>
              {f.unit && <span>{f.unit}</span>}
            </span>
            <span className="l-fact-label">{f.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
