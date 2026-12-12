import { ORNAMENT_ART, ORNAMENT_ART_IDS, type OrnamentArt, type OrnamentArtId, type OrnamentTarget } from "@theme/shared";
import { Art } from "../landing/Art";
import { CropMarks, Flake, RegMark } from "./Shapes";

/**
 * Two strips of washi tape across the page, then every ornament printed on
 * one kiss-cut sheet. Lifting a sticker (hover or focus) peels it back and
 * shows, on the backing paper, where it sticks by default.
 */

const TAPE = ["Christmas", "Halloween", "Eid", "Valentine's", "Independence Day", "Black Friday", "any website", "one script tag"];

function TapeRow({ tone, dir }: { tone: string; dir: "l" | "r" }) {
  const words = [...TAPE, ...TAPE];
  return (
    <div className={`s-tape s-tape-${tone}`} data-tape={dir} aria-hidden>
      <div className="s-tape-track">
        {[0, 1].map((k) => (
          <span key={k} className="s-tape-run">
            {words.map((w, i) => (
              <span key={i} className="s-tape-word">
                {w}
                <Flake size={14} />
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Tapes() {
  return (
    <div className="s-tapes">
      <TapeRow tone="pink" dir="l" />
      <TapeRow tone="butter" dir="r" />
    </div>
  );
}

const WHERE: Record<OrnamentTarget, string> = {
  logo: "your logo",
  headings: "headings",
  "main-heading": "the main heading",
  buttons: "every button",
  "primary-button": "your main button",
  "product-cards": "product cards",
  "product-images": "product images",
  header: "the header",
  nav: "the menu",
  footer: "the footer",
  cart: "the cart icon",
  prices: "prices",
  custom: "an ID or class you name",
};

/** Sticker backgrounds: white ornaments (snow, ice) go on the mat's blue so they can be seen. */
const TINTS = ["#ffe9a3", "#ffd6e2", "#d6efff", "#c9f0d8"];

const SWATCHES = ["#e5383b", "#ffd23f", "#1f8a5b", "#ff8fb1", "#9fd8ff", "#0f1430"];

export function Sheet({ artBase }: { artBase: string }) {
  return (
    <section id="sheet" className="s-paper s-sheet-sec" aria-labelledby="s-sheet-title">
      <div className="s-sec-head">
        <h2 id="s-sheet-title" className="s-h2" data-split>
          Every ornament comes on one sheet.
        </h2>
        <p className="s-sec-lede">
          Each one lands on a part of your site by itself: a hat on the logo, snow on the buttons, tags on product cards. Recolour any layer, change the size, or point it at
          an ID or class of your own.
        </p>
      </div>

      <div className="s-sheet" data-sheet>
        <CropMarks />
        <div className="s-sheet-top">
          <span>
            <strong>Sheet 01</strong> Holiday ornaments
          </span>
          <span className="s-swatches" aria-hidden>
            {SWATCHES.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </span>
          <RegMark />
        </div>
        <ul className="s-sheet-grid">
          {ORNAMENT_ART_IDS.map((id: OrnamentArtId, i) => {
            const a: OrnamentArt = ORNAMENT_ART[id];
            return (
              <li key={id} className="s-sheet-cell">
                <button type="button" className="s-lift" aria-label={`${a.name}: sticks to ${WHERE[a.defaults.target]}`}>
                  <span className="s-backing" aria-hidden>
                    <span className="s-backing-label">sticks to</span>
                    {WHERE[a.defaults.target]}
                  </span>
                  <span className="s-sheet-sticker s-cut" data-sheet-sticker style={{ rotate: `${((i * 7) % 11) - 5}deg`, background: a.edge && id !== "string-lights" ? "var(--s-mat)" : TINTS[i % TINTS.length] }}>
                    <Art art={id} base={artBase} className={`s-sheet-art ${a.edge ? "s-sheet-edge" : ""}`} style={{ aspectRatio: String(a.edge ? 2.6 : a.aspect) }} />
                  </span>
                </button>
                <span className="s-sheet-name">
                  <span className="s-sheet-n">{String(i + 1).padStart(2, "0")}</span> {a.name}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="s-sheet-foot">
          <span>{ORNAMENT_ART_IDS.length} ornaments. Every layer recolours.</span>
          <span className="s-hand">lift one to see where it goes</span>
          <span>Stays still for visitors who prefer less motion.</span>
        </div>
      </div>
    </section>
  );
}
