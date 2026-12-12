import Link from "next/link";
import { HeroStage } from "./HeroStage";
import { Mat } from "./Mat";
import { Flake } from "./Shapes";

/** The top of the page: the nav and the hero, laid out on the cutting mat. */

export function Nav() {
  return (
    <header className="s-nav">
      <Link href="/" className="s-logo" aria-label="themejs home">
        <span className="s-logo-mark s-cut">
          <Flake size={18} />
        </span>
        themejs
      </Link>
      <nav aria-label="Main" className="s-nav-links">
        <a href="#sheet">Ornaments</a>
        <a href="#calendar">Planning</a>
        <a href="#how">How it works</a>
        <a href="#faq">Questions</a>
      </nav>
      <div className="s-nav-end">
        <Link href="/signin" className="s-nav-signin">
          Sign in
        </Link>
        <a href="#join" className="s-btn s-btn-hot">
          Join the waitlist
        </a>
      </div>
    </header>
  );
}

export function Hero({ artBase }: { artBase: string }) {
  return (
    <Mat print="themejs cutting mat, 10 mm grid. Cut along the season." className="s-mat-hero">
      <Nav />
      <section className="s-hero" aria-labelledby="s-title">
        <div className="s-hero-copy">
          <h1 id="s-title" className="s-title" data-title>
            Stick a holiday on any website.
          </h1>
          <p className="s-hero-lede" data-hero-in>
            themejs puts Christmas, Halloween, Eid, Black Friday and more on your site with one script tag: a banner, a countdown, falling snow and ornaments on your logo and buttons. When
            the season ends, it peels itself off.
          </p>
          <div className="s-hero-actions" data-hero-in>
            <a href="#join" className="s-btn s-btn-hot">
              Join the waitlist
            </a>
            <a href="#sheet" className="s-btn s-btn-paper">
              See the sticker sheet
            </a>
          </div>
        </div>
        <HeroStage artBase={artBase} />
      </section>
    </Mat>
  );
}
