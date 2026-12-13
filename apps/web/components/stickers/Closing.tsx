import Link from "next/link";
import { Envelope } from "./Envelope";
import { Mat } from "./Mat";
import { Burst, Scissors } from "./Shapes";

/** The end of the page: the waitlist back on the mat, then a cut line and a sticker you can peel off the footer. */

export function Join() {
  return (
    <Mat print="Cut along the dotted line. Mind your fingers." className="s-mat-join" id="join">
      <section className="s-join" aria-labelledby="s-join-title">
        <div className="s-join-copy">
          <h2 id="s-join-title" className="s-h2 s-h2-mat" data-split>
            Save your spot before the glue dries.
          </h2>
          <p className="s-join-lede">Join the waitlist and we&apos;ll tell you the moment themejs opens, in time to plan your next seasonal campaign.</p>
          <Burst n={12} inner={0.74} color="var(--s-butter)" className="s-join-burst s-cut">
            Free to join
          </Burst>
        </div>
        <Envelope />
      </section>
    </Mat>
  );
}

/** The dotted line the scissors follow as the footer scrolls into view. */
const CUT = "M0 40C140 10 240 70 380 40S620 6 760 38 1000 70 1200 30";

export function Footer() {
  return (
    <footer className="s-foot">
      <div className="s-cutline" data-cutline aria-hidden>
        <svg viewBox="0 0 1200 80" preserveAspectRatio="none">
          <path d={CUT} data-cut-path />
        </svg>
        <span className="s-scissors" data-scissors>
          <Scissors />
        </span>
      </div>
      <div className="s-foot-word-wrap">
        <span className="s-foot-word s-cut" data-foot-word aria-hidden>
          themejs
        </span>
        <p className="s-hand s-foot-hint" aria-hidden>
          this one peels off too
        </p>
      </div>
      <div className="s-foot-row">
        <span>&copy; {new Date().getFullYear()} themejs, part of Clientra. Seasonal themes for any website.</span>
        <nav aria-label="Footer" className="s-foot-nav">
          <a href="#sheet">Ornaments</a>
          <a href="#how">How it works</a>
          <a href="#faq">Questions</a>
          <Link href="/help">Help</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/signin">Sign in</Link>
          <a href="#main">Back to top</a>
        </nav>
      </div>
    </footer>
  );
}
