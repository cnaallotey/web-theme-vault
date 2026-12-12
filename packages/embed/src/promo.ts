import type { Promo } from "@theme/shared";

/**
 * A discount code with a copy button, for the banner and the popup. The code
 * is set with textContent. Copying needs a click, so the page never touches
 * the clipboard on its own; where copying is not allowed the code can still
 * be selected by hand (user-select:all).
 */

export const PROMO_CSS =
  ".pc{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}" +
  ".code{font:700 1em/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em;padding:3px 10px;border:1.5px dashed currentColor;" +
  "border-radius:8px;background:transparent;color:inherit;cursor:pointer;user-select:all;-webkit-user-select:all}" +
  ".code:hover,.code:focus-visible{background:rgba(127,127,127,.2)}";

const COPIED_MS = 2000;

/** `onCopy` runs on every click, whether or not the browser allows copying: the visitor meant to copy. */
export function promoNode(doc: Document, promo: Promo, onCopy?: () => void): HTMLElement {
  const wrap = doc.createElement("span");
  wrap.className = "pc";
  if (promo.label) wrap.append(promo.label);
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "code";
  button.textContent = promo.code;
  button.setAttribute("aria-label", `Copy code ${promo.code}`);
  // Says "Copied" to screen readers too.
  const status = doc.createElement("span");
  status.setAttribute("role", "status");
  status.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";
  let timer: ReturnType<typeof setTimeout> | undefined;
  button.addEventListener("click", () => {
    onCopy?.();
    const clip = doc.defaultView?.navigator.clipboard;
    clip
      ?.writeText(promo.code)
      .then(() => {
        button.textContent = "Copied";
        status.textContent = `Copied ${promo.code}`;
        clearTimeout(timer);
        timer = setTimeout(() => {
          button.textContent = promo.code;
          status.textContent = "";
        }, COPIED_MS);
      })
      .catch(() => {}); // Not allowed here: the code stays on screen to copy by hand.
  });
  wrap.append(button, status);
  return wrap;
}
