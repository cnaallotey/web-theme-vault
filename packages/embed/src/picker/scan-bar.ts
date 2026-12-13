import { PICK_MESSAGE } from "@theme/shared";
import { ATTR } from "../attr";
import { PICK_KEY } from "../storage";
import { CSS } from "./bar-css";
import { buildOutline } from "./scan";
import type { PickerOptions } from "./types";

/**
 * Scan for a theme suggestion (Dec 12), on a preview link opened from the
 * theme editor with ?theme_pick=scan. The page works as usual; a bar offers to
 * scan it. The outline goes only to the dashboard tab that opened this one,
 * and only after that tab has sent the preview token, as picks do.
 */
export function startScan({ win, token }: PickerOptions): () => void {
  const doc = win.document;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = ""): HTMLElementTagNameMap[K] => {
    const n = doc.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const host = el("div");
  host.setAttribute(ATTR, "picker");
  const root = host.attachShadow({ mode: "open" });
  const bar = el("div", "", "bar");
  bar.setAttribute("role", "dialog");
  bar.setAttribute("aria-label", "Scan this page");
  root.append(el("style", CSS), bar);
  doc.documentElement.append(host);

  /** The dashboard's origin, once it has answered with the token. */
  let dashboard: string | null = null;
  let sent = false;

  const button = (text: string, onClick: () => void, cls = "") => {
    const b = el("button", text, cls);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  };

  const render = (note?: string) => {
    const text =
      note ??
      (dashboard
        ? "Scan this page so themejs can suggest a theme that fits it. Only its layout, colours, fonts and element names are read, not its words or anything typed into it."
        : "Waiting for your dashboard. Open this from Suggest from my site in the theme editor, and keep that tab open.");
    const parts: Node[] = [el("p", text)];
    if (!sent) {
      const row = el("div", "", "row");
      const go = button("Scan this page", scan, "go");
      go.disabled = !dashboard;
      row.append(go, button("Stop", stop, "link"));
      parts.push(row);
    }
    bar.replaceChildren(...parts);
  };

  function scan() {
    if (!dashboard || !win.opener) return;
    try {
      win.opener.postMessage({ type: PICK_MESSAGE.scanned, token, outline: buildOutline(win) }, dashboard);
    } catch {
      render("This page could not be scanned. Try another page of your site.");
      return;
    }
    sent = true;
    render("Sent to your dashboard. This tab closes on its own.");
    win.setTimeout(() => win.close(), 900);
  }

  const onMessage = (e: MessageEvent) => {
    const d = e.data as { type?: unknown; token?: unknown } | null;
    if (e.source !== win.opener || !d || d.type !== PICK_MESSAGE.hello || d.token !== token) return;
    dashboard = e.origin;
    render();
  };
  win.addEventListener("message", onMessage);

  function stop() {
    teardown();
    try {
      win.sessionStorage.removeItem(PICK_KEY);
    } catch {
      // Scanning ends with this page.
    }
  }
  function teardown() {
    win.removeEventListener("message", onMessage);
    host.remove();
  }

  render();
  // Says only "ready", with nothing about the page: the dashboard answers with the token.
  try {
    win.opener?.postMessage({ type: PICK_MESSAGE.ready }, "*");
  } catch {
    // No dashboard to send the scan to.
  }
  return teardown;
}
