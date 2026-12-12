"use client";

import type { ContrastIssue, ThemeProblem, ThemeSectionId } from "@theme/shared";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Section } from "./controls";

/**
 * What the theme editor knows about the theme as it changes (Dec 12): problems
 * to fix before saving, colour pairs visitors may find hard to read, and a
 * quiet announcement for screen readers. Shown in each section and in a list
 * at the end that jumps to each one.
 */

export interface EditorStatus {
  problems: ThemeProblem[];
  issues: ContrastIssue[];
  fix: (issue: ContrastIssue) => void;
}

export const StatusContext = createContext<EditorStatus>({ problems: [], issues: [], fix: () => {} });

export const SECTION_TITLES: Record<Exclude<ThemeSectionId, "general">, string> = {
  accent: "Accent colour",
  banner: "Banner",
  countdown: "Countdown",
  popup: "Popup",
  effect: "Effect",
  ornaments: "Ornaments",
  elements: "Site elements",
  logo: "Holiday logo",
};

export const sectionId = (s: ThemeSectionId) => `theme-section-${s}`;

/** Counts for a section's title. */
export function useSectionFlags(section: ThemeSectionId) {
  const { problems, issues } = useContext(StatusContext);
  return { problems: problems.filter((p) => p.section === section).length, warnings: issues.filter((i) => i.section === section).length };
}

/** Moves focus to the field a problem is about, or to its section. */
export function goTo(path: string, section: ThemeSectionId) {
  const field = path ? document.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`) : null;
  const control = field?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea, button");
  const target = control ?? document.getElementById(sectionId(section));
  if (!target) return;
  // A field goes to the middle of the screen; a whole section starts at the top, below the sticky section list.
  target.scrollIntoView({ block: control ? "center" : "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  target.focus({ preventScroll: true });
}

/** Hard-to-read colour pairs in one section, each with a one-click fix. */
export function ReadabilityNotes({ section }: { section: ThemeSectionId }) {
  const { issues, fix } = useContext(StatusContext);
  const mine = issues.filter((i) => i.section === section);
  if (!mine.length) return null;
  return (
    <div className="a-note a-note-warn a-readability">
      <p>
        <strong>Hard to read for some visitors.</strong> Text needs a contrast of at least 4.5 to 1 with what is behind it.
      </p>
      <ul>
        {mine.map((i) => (
          <li key={i.path}>
            {i.what}: {i.ratio} to 1.{" "}
            <button type="button" className="a-textbtn" onClick={() => fix(i)}>
              Use {i.fix === "#ffffff" ? "white" : "dark"} text
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Problems still in a list (like a message left empty) that a field cannot show by itself. */
export function SectionProblems({ section, paths }: { section: ThemeSectionId; paths: string[] }) {
  const { problems } = useContext(StatusContext);
  const mine = problems.filter((p) => p.section === section && paths.includes(p.path));
  if (!mine.length) return null;
  return (
    <ul className="a-field-error a-section-problems">
      {mine.map((p) => (
        <li key={p.text}>{p.text}</li>
      ))}
    </ul>
  );
}

/** The list at the end of the editor: every problem, each a button to its field. */
export function ProblemSummary() {
  const { problems, issues } = useContext(StatusContext);
  if (!problems.length && !issues.length) return null;
  return (
    <div className={`a-note ${problems.length ? "a-note-bad" : "a-note-warn"} a-problems`}>
      {problems.length > 0 && (
        <>
          <p>
            <strong>{problems.length === 1 ? "1 thing to fix before saving:" : `${problems.length} things to fix before saving:`}</strong>
          </p>
          <ul>
            {problems.map((p) => (
              <li key={p.text}>
                <button type="button" className="a-textbtn" onClick={() => goTo(p.path, p.section)}>
                  {p.text}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {issues.length > 0 && (
        <>
          <p>
            <strong>{issues.length === 1 ? "1 colour pair may be hard to read." : `${issues.length} colour pairs may be hard to read.`}</strong> You can still save.
          </p>
          <ul>
            {issues.map((i) => (
              <li key={i.path}>
                <button type="button" className="a-textbtn" onClick={() => goTo(i.path, i.section)}>
                  {i.what}: {i.ratio} to 1
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/**
 * Says how many problems there are to screen readers, a moment after typing
 * stops, instead of on every key press. Also says when undo or redo happened.
 */
export function Announcer({ message }: { message: string }) {
  const { problems } = useContext(StatusContext);
  const [said, setSaid] = useState("");
  const count = problems.length;
  useEffect(() => {
    const t = setTimeout(() => setSaid(count === 0 ? "" : count === 1 ? "1 thing to fix before saving." : `${count} things to fix before saving.`), 1200);
    return () => clearTimeout(t);
  }, [count]);
  return (
    <div className="sr-only" aria-live="polite" aria-atomic="true">
      {message || said}
    </div>
  );
}

/** Links to each section, with whether it is on and what needs attention. */
export function SectionNav({ on }: { on: Partial<Record<ThemeSectionId, boolean>> }) {
  const { problems, issues } = useContext(StatusContext);
  return (
    <nav className="a-section-nav" aria-label="Theme sections">
      <ul>
        {(Object.keys(SECTION_TITLES) as (keyof typeof SECTION_TITLES)[]).map((s) => {
          const bad = problems.filter((p) => p.section === s).length;
          const warn = issues.filter((i) => i.section === s).length;
          const state = [on[s] ? "on" : "off", bad ? `${bad} to fix` : "", warn ? `${warn} hard to read` : ""].filter(Boolean).join(", ");
          return (
            <li key={s}>
              <a
                href={`#${sectionId(s)}`}
                data-on={on[s] || undefined}
                data-bad={bad || undefined}
                data-warn={warn || undefined}
                aria-label={`${SECTION_TITLES[s]}, ${state}`}
                onClick={(e) => {
                  e.preventDefault();
                  goTo("", s);
                }}
              >
                <span className="a-section-nav-dot" aria-hidden />
                {SECTION_TITLES[s]}
                {bad > 0 && (
                  <span className="a-section-nav-count" aria-hidden>
                    {bad}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** A section of the editor with its anchor for the section list, and its counts on the title. */
export function EditorSection({ id, title, aside, children }: { id: ThemeSectionId; title: string; aside?: ReactNode; children: ReactNode }) {
  const flags = useSectionFlags(id);
  return (
    <Section id={sectionId(id)} title={title} aside={aside} flags={flags}>
      {children}
    </Section>
  );
}
