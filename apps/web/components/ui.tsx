import Link from "next/link";
import type { ReactNode } from "react";
import { describeThemeProblem } from "@theme/shared";
import type { ActionResult } from "../lib/next/action-result";

/**
 * The dashboard's building blocks, drawn as the workbench next to the
 * landing page's cutting mat: white sheets on graph paper, candy pill
 * buttons and sticker badges. Styles live in app/app.css.
 */

export function Card({ title, children, aside, id }: { title?: string; children: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <section className="a-card" id={id}>
      {(title || aside) && (
        <div className="a-card-head">
          {title && <h2 className="a-card-title">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** The top of every page: an optional way back, the title, then anything that belongs beside it. */
export function PageHead({ back, title, children }: { back?: { href: string; label: string }; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="a-head">
      {back && (
        <Link href={back.href} className="a-back">
          <span aria-hidden>←</span> {back.label}
        </Link>
      )}
      <div className="a-head-row">
        <h1 className="a-title">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  disabled,
  type = "submit",
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  type?: "submit" | "button";
}) {
  return (
    <button type={type} disabled={disabled} className={`a-btn a-btn-${variant}`}>
      {children}
    </button>
  );
}

export const inputClass = "a-input";

/** The labelled field, a client component so hints and errors can be tied to the control (Dec 12). */
export { Field } from "./Field";

/** Theme check errors in plain words (Dec 12); other details as they are. */
const readable = (d: string) => (/^(?:theme|settings)[.[:]/.test(d) ? describeThemeProblem(d).text : d);

export function Result({ result }: { result: ActionResult<unknown> }) {
  if (!result.message) return null;
  return (
    <div role={result.ok ? "status" : "alert"} className={`a-note ${result.ok ? "a-note-ok" : "a-note-bad"}`}>
      <p>{result.message}</p>
      {result.details && result.details.length > 0 && (
        <ul>
          {result.details.map((d) => (
            <li key={d}>{readable(d)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A campaign's state as a little sticker: butter when scheduled, pine when live, berry when off. */
export function StateBadge({ state }: { state: string }) {
  return (
    <span className="a-badge" data-state={state}>
      {state === "live" && <span className="a-badge-dot" aria-hidden />}
      {state}
    </span>
  );
}

/** What an empty list says instead: a handwritten note pointing at the next step. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="a-empty">
      <p className="a-empty-note">{children}</p>
      <svg className="a-empty-arrow" viewBox="0 0 60 70" aria-hidden>
        <path d="M14 4c22 6 34 24 30 52" />
        <path d="M34 48l10 10 8-12" />
      </svg>
    </div>
  );
}
