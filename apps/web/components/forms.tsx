"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionResult } from "../lib/next/action-result";
import type { PreviewLinks } from "../app/(app)/actions";
import { Button, Result } from "./ui";

type Action<T = undefined> = (prev: ActionResult<T>, form: FormData) => Promise<ActionResult<T>>;

/** A form bound to a server action, with its result shown under it. */
export function ActionForm({
  action,
  hidden = {},
  submit,
  variant = "primary",
  children,
  className = "space-y-4",
}: {
  action: Action;
  hidden?: Record<string, string>;
  submit: string;
  variant?: "primary" | "secondary" | "danger";
  children?: ReactNode;
  className?: string;
}) {
  const [result, formAction, pending] = useActionState(action, { ok: false });
  return (
    <form action={formAction} className={className}>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <div className="flex flex-wrap items-center gap-3">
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
}: {
  action: Action<PreviewLinks>;
  hidden: Record<string, string>;
  children?: ReactNode;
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
      <p className="text-xs text-slate-500">Previews use the last saved version. Save first to preview your changes.</p>
      <Result result={result} />
      {links && (
        <div className="space-y-3">
          <ul className="space-y-1 text-sm">
            {links.siteUrl && (
              <li>
                <a className="font-medium text-blue-700 underline" href={links.siteUrl} target="_blank" rel="noopener noreferrer">
                  Open the real site in preview mode
                </a>{" "}
                <span className="text-slate-500">(only this link shows the draft; visitors never see it)</span>
              </li>
            )}
            <li className="text-slate-500">Link expires {new Date(links.expiresAt).toLocaleString()}.</li>
          </ul>
          <iframe
            title="Theme preview on a sample page"
            src={links.sampleUrl}
            // Scripts only, in an opaque origin: the frame cannot reach the dashboard.
            sandbox="allow-scripts"
            className="h-[520px] w-full rounded-lg border border-slate-200 bg-white"
          />
        </div>
      )}
    </div>
  );
}

export function CopyText({ value }: { value: string }) {
  return (
    <div className="flex items-start gap-2">
      <code className="block flex-1 overflow-x-auto whitespace-pre rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-100">{value}</code>
      <button
        type="button"
        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-50"
        onClick={(e) => {
          void navigator.clipboard?.writeText(value);
          e.currentTarget.textContent = "Copied";
        }}
      >
        Copy
      </button>
    </div>
  );
}
