"use client";

import { animate, stagger } from "animejs";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { joinWaitlistAction } from "../../app/waitlist-action";
import { Art } from "./Art";
import { ArrowDot } from "./Marks";

const ROLES = [
  { value: "store", label: "I run an online store" },
  { value: "agency", label: "I build sites for clients" },
  { value: "other", label: "Something else" },
];

/** Email, an optional "who are you", and a hidden field only bots fill in. */
export function WaitlistForm({ artBase, tone = "light" }: { artBase: string; tone?: "light" | "dark" }) {
  const [result, action, pending] = useActionState(joinWaitlistAction, { ok: false });
  const id = useId();
  // Controlled, so the address survives React resetting the form after an error.
  const [email, setEmail] = useState("");
  const done = useRef<HTMLDivElement>(null);
  const error = !result.ok && result.message;

  useEffect(() => {
    if (!result.ok || !done.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    animate(done.current, { opacity: [0, 1], y: [12, 0], duration: 500, ease: "outQuad" });
    animate(done.current.querySelectorAll(".l-done-flake"), {
      y: [-30, 40],
      x: () => [0, Math.round(Math.random() * 60 - 30)],
      opacity: [1, 0],
      rotate: () => [0, Math.round(Math.random() * 360)],
      duration: 1400,
      delay: stagger(40),
      ease: "outQuad",
    });
  }, [result.ok]);

  if (result.ok) {
    return (
      <div ref={done} className={`l-done l-done-${tone}`} role="status">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} className="l-done-flake" aria-hidden />
        ))}
        <p className="l-done-title">{result.message}</p>
        <p className="l-done-note">Nothing else to do for now. Keep an eye on your inbox.</p>
      </div>
    );
  }

  return (
    <form action={action} className={`l-form l-form-${tone}`} noValidate={false}>
      <div className="l-form-row">
        <label htmlFor={`${id}-email`} className="l-sr">
          Email address
        </label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@yourstore.com"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-note`}
          className="l-input"
        />
        <button type="submit" className="l-cta" disabled={pending}>
          <span>{pending ? "Joining…" : "Join the waitlist"}</span>
          <ArrowDot tone={tone === "dark" ? "dark" : "light"} />
          <Art art="snow-pile" base={artBase} className="l-cta-snow" />
        </button>
      </div>
      <fieldset className="l-roles">
        <legend className="l-sr">Which describes you? (optional)</legend>
        {ROLES.map((r) => (
          <label key={r.value} className="l-role">
            <input type="radio" name="role" value={r.value} />
            <span>{r.label}</span>
          </label>
        ))}
      </fieldset>
      {/* Hidden from people; bots that fill it in are ignored. */}
      <div className="l-trap" aria-hidden>
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error ? (
        <p id={`${id}-error`} className="l-form-error" role="alert">
          {error}
        </p>
      ) : (
        <p id={`${id}-note`} className="l-form-note">
          We only email you about the launch, and never share your address.
        </p>
      )}
    </form>
  );
}
