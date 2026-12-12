"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import type { ActionResult } from "../lib/next/action-result";
import type { PreviewLinks } from "../app/(app)/actions";
import { Button, Result } from "./ui";

type Action<T = undefined> = (prev: ActionResult<T>, form: FormData) => Promise<ActionResult<T>>;

/**
 * A form bound to a server action, with its result shown under it.
 *
 * `keepValues` is for forms full of controlled editors (the theme editor):
 * React resets a form after its action finishes, which leaves controlled
 * selects and checkboxes showing their first values while the state behind
 * them is current. Submitting through onSubmit skips that reset.
 */
export function ActionForm({
  action,
  hidden = {},
  submit,
  variant = "primary",
  children,
  className = "space-y-4",
  keepValues = false,
}: {
  action: Action;
  hidden?: Record<string, string>;
  submit: string;
  variant?: "primary" | "secondary" | "danger";
  children?: ReactNode;
  className?: string;
  keepValues?: boolean;
}) {
  const [result, formAction, pending] = useActionState(action, { ok: false });
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={
        keepValues
          ? (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
              startTransition(() => formAction(data));
            }
          : undefined
      }
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <div className="a-actions">
        <Button variant={variant} disabled={pending}>
          {pending ? "Working…" : submit}
        </Button>
      </div>
      <Result result={result} />
    </form>
  );
}

/**
 * Creates a private preview link, then shows the sample page in a frame and a
 * link to open the real site in preview mode.
 */
export function PreviewPanel({
  action,
  hidden,
  children,
  note = "Previews use the last saved version. Save first to preview your changes.",
}: {
  action: Action<PreviewLinks>;
  hidden: Record<string, string>;
  children?: ReactNode;
  /** The line under the button. */
  note?: string;
}) {
  const [result, formAction, pending] = useActionState(action, { ok: false });
  const links = result.ok ? result.data : undefined;
  return (
    <div className="space-y-4">
      <form action={formAction} className="flex flex-wrap items-end gap-3">
        {Object.entries(hidden).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {children}
        <Button variant="secondary" disabled={pending}>
          {pending ? "Creating…" : "Create preview link"}
        </Button>
      </form>
      <p className="a-hint">{note}</p>
      <Result result={result} />
      {links && (
        <div className="space-y-3">
          <ul className="a-preview-links">
            {links.siteUrl && (
              <li>
                <a className="a-link" href={links.siteUrl} target="_blank" rel="noopener noreferrer">
                  Open the real site in preview mode
                </a>{" "}
                <span className="a-muted">(only this link shows the draft; visitors never see it)</span>
              </li>
            )}
            <li className="a-muted">Link expires {new Date(links.expiresAt).toLocaleString()}.</li>
          </ul>
          <iframe
            title="Theme preview on a sample page"
            src={links.sampleUrl}
            // Scripts only, in an opaque origin: the frame cannot reach the dashboard.
            sandbox="allow-scripts"
            className="a-frame"
          />
        </div>
      )}
    </div>
  );
}

export function CopyText({ value }: { value: string }) {
  return (
    <div className="a-code">
      <code>{value}</code>
      <button
        type="button"
        className="a-copy"
        onClick={(e) => {
          void navigator.clipboard?.writeText(value);
          e.currentTarget.textContent = "Copied";
          e.currentTarget.dataset.done = "";
        }}
      >
        Copy
      </button>
    </div>
  );
}
