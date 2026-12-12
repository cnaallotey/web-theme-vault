"use client";

import { useActionState, useState } from "react";
import type { ActionResult } from "../lib/next/action-result";
import { CopyText } from "./forms";
import { Button, Field, Result, inputClass } from "./ui";

type Action<T = undefined> = (prev: ActionResult<T>, form: FormData) => Promise<ActionResult<T>>;

/** Makes an approval link and shows it once, to copy. */
export function ApprovalLinkMaker({ action, campaignId, hasLink }: { action: Action<{ url: string; expiresAt: string; replaced: boolean }>; campaignId: string; hasLink: boolean }) {
  const [result, formAction, pending] = useActionState(action, { ok: false });
  return (
    <div className="a-stack">
      <form action={formAction}>
        <input type="hidden" name="campaignId" value={campaignId} />
        <Button variant="secondary" disabled={pending}>
          {pending ? "Making…" : hasLink ? "Make a new link" : "Make an approval link"}
        </Button>
      </form>
      {result.ok && result.data ? (
        <div className="a-stack">
          <p>Copy this link now and send it to your client. It is shown only once{result.data.replaced ? ", and the older link no longer works" : ""}.</p>
          <CopyText value={result.data.url} />
        </div>
      ) : (
        <Result result={result} />
      )}
    </div>
  );
}

/**
 * Approve or ask for changes. `version` is the version on screen: if the
 * agency changed the campaign since, the server refuses and asks for a reload.
 */
export function DecisionForm({ action, hidden, version, askName }: { action: Action; hidden: Record<string, string>; version: string; askName?: boolean }) {
  const [result, formAction, pending] = useActionState(action, { ok: false });
  const [decision, setDecision] = useState<"approved" | "changes">("approved");
  return (
    <form action={formAction} className="a-decide">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="version" value={version} />
      <fieldset className="a-decide-choice">
        <legend>Your answer</legend>
        <label>
          <input type="radio" name="decision" value="approved" checked={decision === "approved"} onChange={() => setDecision("approved")} /> Approve it
        </label>
        <label>
          <input type="radio" name="decision" value="changes" checked={decision === "changes"} onChange={() => setDecision("changes")} /> Ask for changes
        </label>
      </fieldset>
      {askName && (
        <Field label="Your name" hint="The agency sees it next to your answer.">
          <input name="name" required maxLength={80} autoComplete="name" className={inputClass} />
        </Field>
      )}
      <Field label={decision === "changes" ? "What should change?" : "Note (optional)"}>
        <textarea name="note" rows={4} maxLength={1000} required={decision === "changes"} className={inputClass} />
      </Field>
      <div className="a-actions">
        <Button disabled={pending}>{pending ? "Sending…" : decision === "approved" ? "Approve" : "Send to the agency"}</Button>
      </div>
      <Result result={result} />
    </form>
  );
}
