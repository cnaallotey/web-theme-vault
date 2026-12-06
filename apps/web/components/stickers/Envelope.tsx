"use client";

import { createTimeline, stagger, utils } from "animejs";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { joinWaitlistAction } from "../../app/waitlist-action";
import { Flake } from "./Shapes";

/**
 * The waitlist form, written on a letter that sits in an envelope. Once the
 * address is in, the letter slides in, the flap closes, a stamp lands and the
 * envelope is posted off the mat.
 */

const ROLES = [
  { value: "store", label: "I run an online store" },
  { value: "agency", label: "I build sites for clients" },
  { value: "other", label: "Something else" },
];

export function Envelope() {
  const [result, action, pending] = useActionState(joinWaitlistAction, { ok: false });
  const id = useId();
  const [email, setEmail] = useState("");
  const env = useRef<HTMLDivElement>(null);
  const error = !result.ok && result.message;

  useEffect(() => {
    const el = env.current;
    if (!result.ok || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tl = createTimeline({ defaults: { ease: "outQuad" } });
    tl.add(el.querySelector(".s-letter")!, { y: [-70, 0], duration: 500 })
      .add(el.querySelector(".s-flap")!, { rotateX: [180, 0], duration: 500, ease: "inOutQuad" }, "-=100")
      .add(el.querySelector(".s-stamp")!, { scale: [2.6, 1], opacity: [0, 1], rotate: [-30, 8], duration: 450, ease: "outBack(2)" })
      .add(el.querySelectorAll(".s-env-spark"), { scale: [0, 1], opacity: [1, 0], x: () => utils.random(-90, 90), y: () => utils.random(-90, 20), duration: 900, delay: stagger(25) }, "<<")
      .add(el.querySelector(".s-env-body")!, { rotate: [0, -4, 3, 0], duration: 500 })
      .add(el.querySelector(".s-done-note")!, { opacity: [0, 1], y: [10, 0], duration: 400 });
    return () => {
      tl.revert();
    };
  }, [result.ok]);

  return (
    <div className={`s-envelope ${result.ok ? "is-sent" : ""}`} ref={env}>
      <div className="s-env-body">
        <span className="s-flap" aria-hidden />
        <span className="s-stamp s-cut" aria-hidden>
          <Flake size={22} />
          <small>1st class</small>
        </span>
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i} className={`s-env-spark s-env-spark-${i % 3}`} aria-hidden />
        ))}
        <div className="s-letter">
          {result.ok ? (
            <div className="s-done" role="status">
              <p className="s-done-title">{result.message}</p>
              <p className="s-done-note">Nothing else to do for now. Keep an eye on your inbox.</p>
            </div>
          ) : (
            <form action={action} className="s-form">
              <label htmlFor={`${id}-email`} className="s-form-label">
                Your email address
              </label>
              <div className="s-form-row">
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
                  className="s-input"
                />
                <button type="submit" className="s-btn s-btn-hot" disabled={pending}>
                  {pending ? "Posting…" : "Join the waitlist"}
                </button>
              </div>
              <fieldset className="s-roles">
                <legend className="s-form-label">Which describes you? (optional)</legend>
                {ROLES.map((r) => (
                  <label key={r.value} className="s-role">
                    <input type="radio" name="role" value={r.value} />
                    <span>{r.label}</span>
                  </label>
                ))}
              </fieldset>
              {/* Hidden from people; bots that fill it in are ignored. */}
              <div className="s-trap" aria-hidden>
                <label>
                  Website <input name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              {error ? (
                <p id={`${id}-error`} className="s-form-error" role="alert">
                  {error}
                </p>
              ) : (
                <p id={`${id}-note`} className="s-form-note">
                  We only email you about the launch, and never share your address.
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
