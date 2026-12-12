import Link from "next/link";
import { PageHead } from "../../components/ui";
import { inSection, searchHelp, SECTIONS, type HelpSection } from "../../lib/help";

/** The help centre's front page: search, then every article by section. */
export default async function HelpPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").slice(0, 100).trim();
  const found = q ? searchHelp(q) : null;
  return (
    <>
      <PageHead title="How can we help?">
        <p className="a-head-note">Guides for running holiday themes on your sites, for your clients, and for the developers who install the script.</p>
      </PageHead>

      <form method="get" role="search" className="h-search">
        <label htmlFor="help-q" className="sr-only">
          Search the help centre
        </label>
        <input id="help-q" name="q" type="search" defaultValue={q} placeholder="Search, for example: approval link, Easter, CSP" maxLength={100} />
        <button className="a-btn a-btn-primary">Search</button>
      </form>

      {found && (
        <section className="h-results" aria-live="polite">
          <h2>{found.length ? `${found.length === 1 ? "1 article" : `${found.length} articles`} for “${q}”` : `Nothing found for “${q}”`}</h2>
          {found.length ? (
            <ul className="h-list">
              {found.map((a) => (
                <li key={a.slug}>
                  <Link href={`/help/${a.slug}`}>{a.title}</Link>
                  <span>{a.summary}</span>
                  <small>{SECTIONS[a.section].title}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p>Try fewer or different words, or browse the guides below.</p>
          )}
        </section>
      )}

      <div className="h-sections">
        {(Object.keys(SECTIONS) as HelpSection[]).map((s) => (
          <section key={s} className="h-section" id={s} aria-labelledby={`h-${s}`}>
            <h2 id={`h-${s}`}>{SECTIONS[s].title}</h2>
            <p>{SECTIONS[s].blurb}</p>
            <ul className="h-list">
              {inSection(s).map((a) => (
                <li key={a.slug}>
                  <Link href={`/help/${a.slug}`}>{a.title}</Link>
                  <span>{a.summary}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
