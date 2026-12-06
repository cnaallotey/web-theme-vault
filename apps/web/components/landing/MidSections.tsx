import { Art } from "./Art";
import { CHANGES, STEPS } from "./content";
import { CopySnippet } from "./CopySnippet";
import { SeasonPlanner } from "./SeasonPlanner";
import { CDN_HOST } from "./TopSections";
import { WinterCanvas } from "./WinterCanvas";

/** A small looping demo for each kind of change. */
function Vignette({ id, artBase }: { id: string; artBase: string }) {
  switch (id) {
    case "banner":
      return (
        <div className="l-v l-v-page" data-vignette="banner" aria-hidden>
          <span className="l-v-bar">
            <i />
            <i />
            <i />
            <b>maple-and-co.example</b>
          </span>
          <span className="l-v-lines" />
          <span className="l-v-banner">
            <span>Holiday sale ends in</span>
            {["2d", "04h", "17m", "09s"].map((d) => (
              <b key={d} className="l-v-digit">
                {d}
              </b>
            ))}
          </span>
        </div>
      );
    case "effects":
      return (
        <div className="l-v l-v-night" data-vignette="effects" aria-hidden>
          <span className="l-v-moon" />
          {Array.from({ length: 26 }, (_, i) => (
            <i key={i} className="l-v-flake" />
          ))}
        </div>
      );
    case "ornaments":
      return (
        <div className="l-v l-v-page" data-vignette="ornaments" aria-hidden>
          <span className="l-v-logo">
            Maple &amp; Co.
            <Art art="santa-hat" base={artBase} className="l-v-hat" />
          </span>
          <span className="l-v-btn">
            Add to cart
            <Art art="snow-pile" base={artBase} className="l-v-snow" />
          </span>
        </div>
      );
    default:
      return (
        <div className="l-v l-v-page l-v-center" data-vignette="elements" aria-hidden>
          <span className="l-v-button">Add to cart</span>
          <span className="l-v-swatches">
            <i style={{ background: "#c62828" }} />
            <i style={{ background: "#0f1e3d" }} />
            <i style={{ background: "#facc15" }} />
            <i style={{ background: "#1f2937" }} />
          </span>
        </div>
      );
  }
}

export function Changes({ artBase }: { artBase: string }) {
  return (
    <section id="changes" className="l-section" aria-labelledby="changes-title">
      <div className="l-head l-head-center">
        <h2 id="changes-title" className="l-h2">
          Everything a seasonal theme can change on your site
        </h2>
        <p className="l-sub">One theme covers the banner, the effects, the ornaments and how your buttons look. All of it comes and goes together.</p>
      </div>
      <div className="l-bento" data-reveal>
        {CHANGES.map((c) => (
          <article key={c.id} className={`l-card l-bento-card l-bento-${c.id}`}>
            <Vignette id={c.id} artBase={artBase} />
            <div className="l-bento-text">
              <h3 className="l-h3">{c.name}</h3>
              <p>{c.body}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Planner() {
  return (
    <section className="l-section l-planner-section" aria-labelledby="planner-title">
      <div className="l-head l-head-center">
        <h2 id="planner-title" className="l-h2">
          Schedule Christmas, New Year and Black Friday themes months ahead
        </h2>
        <p className="l-sub">Plan the whole holiday season in October, then forget about it. Switch a campaign off and see your site go back to normal.</p>
      </div>
      <SeasonPlanner />
      <ul className="l-promises" data-reveal>
        <li>
          <h3 className="l-h3">Starts on time</h3>
          <p>Set a start date and time in your own time zone. Visitors see the theme within five minutes of it.</p>
        </li>
        <li>
          <h3 className="l-h3">Ends completely</h3>
          <p>The banner, snow, ornaments and restyled buttons all disappear on the end date. Nothing to undo.</p>
        </li>
        <li>
          <h3 className="l-h3">Off switch</h3>
          <p>Changed your mind mid-campaign? Switch it off and it leaves your site within five minutes.</p>
        </li>
      </ul>
    </section>
  );
}

const SNIPPET = `<script async src="${CDN_HOST}/theme.js" data-site="YOUR_SITE_ID"></script>`;
const STEP_META = ["About two minutes", "Built in, or your own", "Live within five minutes"];

/** The picture at the top of each step card: a glimpse of that step in the dashboard. */
function StepGlimpse({ i }: { i: number }) {
  if (i === 0) return <CopySnippet text={SNIPPET} />;
  if (i === 1)
    return (
      <div className="l-glimpse" aria-hidden>
        <span className="l-glimpse-k">Theme</span>
        <span className="l-glimpse-chips">
          <b data-on>Christmas</b>
          <b>New Year</b>
          <b>Black Friday</b>
        </span>
        <span className="l-glimpse-swatches">
          <i style={{ background: "#14532d" }} />
          <i style={{ background: "#c62828" }} />
          <i style={{ background: "#fffdf8" }} />
          <i style={{ background: "#f2c14e" }} />
        </span>
      </div>
    );
  return (
    <div className="l-glimpse" aria-hidden>
      <span className="l-glimpse-k">Christmas</span>
      <span className="l-glimpse-dates">
        <b>Dec 1, 09:00</b>
        <span>to</span>
        <b>Dec 26, 23:59</b>
      </span>
      <span className="l-glimpse-live">
        <span className="l-switch l-switch-static" data-on>
          <span />
        </span>
        Published
      </span>
    </div>
  );
}

export function Steps() {
  return (
    <section id="how" className="l-section" aria-labelledby="how-title">
      <div className="l-head l-head-split">
        <h2 id="how-title" className="l-h2">
          Add a holiday theme to your website in three steps
        </h2>
        <p className="l-sub">Paste a tag, pick a theme, set the dates. Most sites are ready for the season in an afternoon, and next year it&apos;s one click.</p>
      </div>
      <div className="l-steps-panel">
        <WinterCanvas kind="landscape" className="l-steps-gl" />
        <ol className="l-steps-cards" data-reveal>
          {STEPS.map((s, i) => (
            <li key={s.title} className="l-step">
              <StepGlimpse i={i} />
              <h3 className="l-h3">
                <span className="l-step-n">{String(i + 1).padStart(2, "0")}</span>
                {s.title}
              </h3>
              <p>{s.body}</p>
              <span className="l-step-meta">{STEP_META[i]}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
