import { PICK_MESSAGE } from "@theme/shared";
import { ATTR } from "../attr";
import { PICK_KEY } from "../storage";
import { choicesFor, nameable, type Choice } from "./selectors";
import type { PickerOptions } from "./types";

/**
 * Click-to-pick on the owner's own site. A bar in a Shadow DOM lets the owner
 * switch between picking and browsing. While picking, clicks on the page do
 * nothing but choose an element, which is outlined with every other element of
 * the same name.
 *
 * The pick goes back to the dashboard tab that opened this one, and only after
 * that tab has sent the preview token, so it reaches nobody else. When it
 * cannot (the site cuts the link between tabs), the bar shows the name to copy.
 */

const CSS = `
:host{all:initial}
.box{position:fixed;z-index:2147483646;pointer-events:none;box-sizing:border-box;border:2px solid #2563eb;background:rgba(37,99,235,.12);border-radius:3px}
.box.also{border-style:dashed;background:rgba(37,99,235,.05)}
.bar{position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));box-sizing:border-box;padding:14px;border-radius:12px;
background:#fff;color:#0f172a;box-shadow:0 10px 30px rgba(15,23,42,.25),0 0 0 1px rgba(15,23,42,.08);font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
p{margin:0 0 10px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{font:inherit;font-weight:600;padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;cursor:pointer}
button[aria-pressed=true],button.go{background:#2563eb;border-color:#2563eb;color:#fff}
button:focus-visible,input:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
.link{border:0;padding:0;background:none;color:#475569;font-weight:500;text-decoration:underline;margin-left:auto}
ul{list-style:none;margin:0 0 10px;padding:0}
label{display:flex;gap:8px;align-items:baseline;padding:4px 0;cursor:pointer}
code{font:13px ui-monospace,Menlo,monospace;word-break:break-all;background:#f1f5f9;padding:1px 4px;border-radius:4px}
small{color:#475569;font-size:12px}
`;

const PAGE_CSS = "*{cursor:crosshair!important}";
const MAX_OUTLINES = 40;

export function startPicker({ win, token }: PickerOptions): () => void {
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
  const style = el("style", CSS);
  const outlines = el("div");
  const bar = el("div", "", "bar");
  bar.setAttribute("role", "dialog");
  bar.setAttribute("aria-label", "Pick an element");
  root.append(style, outlines, bar);
  doc.documentElement.append(host);

  const pageStyle = el("style", PAGE_CSS);
  pageStyle.setAttribute(ATTR, "picker");

  let picking = true;
  let hovered: Element | null = null;
  let picked: { el: Element; choices: Choice[]; chosen: number } | null = null;
  /** The dashboard's origin, once it has answered with the token. */
  let dashboard: string | null = null;

  const ours = (e: Event) => e.composedPath().includes(host);

  // Outlines follow the page as it scrolls, redrawn at most once a frame.
  let frame = 0;
  const draw = () => {
    frame = 0;
    const boxes: [Element, boolean][] = [];
    if (picked) {
      boxes.push([picked.el, false]);
      const sel = picked.choices[picked.chosen]?.selector;
      if (sel) for (const m of Array.from(doc.querySelectorAll(sel)).slice(0, MAX_OUTLINES)) if (m !== picked.el) boxes.push([m, true]);
    } else if (picking && hovered) boxes.push([hovered, false]);
    outlines.replaceChildren(
      ...boxes.map(([target, also]) => {
        const r = target.getBoundingClientRect();
        const b = el("div", "", also ? "box also" : "box");
        b.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
        return b;
      }),
    );
  };
  const redraw = () => {
    frame ||= win.requestAnimationFrame(draw);
  };

  const button = (text: string, onClick: () => void, cls = "") => {
    const b = el("button", text, cls);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  };

  const render = (note?: string) => {
    const parts: Node[] = [];
    if (picked) {
      const { choices, chosen } = picked;
      parts.push(el("p", note ?? (choices.length > 1 ? "Choose how to name it:" : "This element is named:")));
      const list = el("ul");
      choices.forEach((c, i) => {
        const label = el("label");
        const radio = el("input");
        radio.type = "radio";
        radio.name = "choice";
        radio.checked = i === chosen;
        radio.addEventListener("change", () => {
          picked!.chosen = i;
          render(note);
          redraw();
        });
        label.append(radio, el("code", c.selector), el("small", c.count === 1 ? "only this one" : `${c.count} on this page`));
        const item = el("li");
        item.append(label);
        list.append(item);
      });
      const row = el("div", "", "row");
      row.append(
        button(dashboard ? "Use this" : "Copy", () => send(choices[picked!.chosen]!.selector), "go"),
        button("Pick again", () => {
          picked = null;
          render();
          redraw();
        }),
      );
      parts.push(list, row);
      if (!dashboard) parts.push(el("p", "Paste it into the ID or class field in your dashboard.", ""));
    } else {
      parts.push(el("p", note ?? (picking ? "Click the element you want. Links and buttons will not work while you pick." : "Move around your site, then pick on any page.")));
      const row = el("div", "", "row");
      const mode = (on: boolean, text: string) => {
        const b = button(text, () => setPicking(on));
        b.setAttribute("aria-pressed", String(picking === on));
        return b;
      };
      row.append(mode(true, "Pick"), mode(false, "Browse"), button("Stop picking", stop, "link"));
      parts.push(row);
    }
    bar.replaceChildren(...parts);
  };

  const setPicking = (on: boolean) => {
    picking = on;
    hovered = null;
    if (on) (doc.head ?? doc.documentElement).append(pageStyle);
    else pageStyle.remove();
    render();
    redraw();
  };

  const send = (selector: string) => {
    if (dashboard && win.opener) {
      win.opener.postMessage({ type: PICK_MESSAGE.picked, token, selector }, dashboard);
      picked = null;
      setPicking(false);
      render(`Sent ${selector} to your dashboard. This tab closes on its own.`);
      win.setTimeout(() => win.close(), 900);
      return;
    }
    void win.navigator.clipboard?.writeText(selector).catch(() => {});
    render(`Copied ${selector}. If it did not copy, select it here:`);
  };

  // While picking, the page gets no presses or clicks at all, so nothing navigates or opens.
  const block = (e: Event) => {
    if (!picking || ours(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  // A click on another element replaces the pick.
  const onClick = (e: MouseEvent) => {
    if (!picking || ours(e)) return;
    block(e);
    const target = nameable(e.target as Element, doc);
    if (!target) {
      render("That part of the page has no ID or class around it, so it cannot be named. Try something close to it.");
      return;
    }
    picked = { el: target, choices: choicesFor(target, doc), chosen: 0 };
    render();
    redraw();
  };
  const onHover = (e: Event) => {
    if (!picking || picked || ours(e)) return;
    hovered = nameable(e.target as Element, doc);
    redraw();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (picked) picked = null;
    else if (picking) setPicking(false);
    render();
    redraw();
  };
  const onMessage = (e: MessageEvent) => {
    const d = e.data as { type?: unknown; token?: unknown } | null;
    if (e.source !== win.opener || !d || d.type !== PICK_MESSAGE.hello || d.token !== token) return;
    dashboard = e.origin;
    render();
  };

  const listeners: [string, EventListener][] = [
    ["click", onClick as EventListener],
    ["pointerdown", block],
    ["mousedown", block],
    ["pointerup", block],
    ["mouseup", block],
    ["submit", block],
    ["mouseover", onHover],
    ["focusin", onHover],
    ["keydown", onKey as EventListener],
    ["scroll", redraw],
    ["resize", redraw],
  ];
  for (const [type, fn] of listeners) win.addEventListener(type, fn, true);
  win.addEventListener("message", onMessage);

  function stop() {
    teardown();
    try {
      win.sessionStorage.removeItem(PICK_KEY);
    } catch {
      // Picking ends with this page.
    }
  }
  function teardown() {
    for (const [type, fn] of listeners) win.removeEventListener(type, fn, true);
    win.removeEventListener("message", onMessage);
    if (frame) win.cancelAnimationFrame(frame);
    pageStyle.remove();
    host.remove();
  }

  setPicking(true);
  // Says only "ready", with nothing about the page: the dashboard answers with the token.
  try {
    win.opener?.postMessage({ type: PICK_MESSAGE.ready }, "*");
  } catch {
    // No dashboard to talk to: picks are copied by hand.
  }
  return teardown;
}
