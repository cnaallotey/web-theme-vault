/**
 * Loads an optional part of the script (the ornament engine, the effects) once
 * per page, from the same origin as theme.js, with Subresource Integrity. The
 * part registers itself on window under its key. Resolves to null if it cannot
 * be loaded (blocked by the site's CSP, offline, timed out): the rest of the
 * theme still shows.
 */

export interface Part {
  v: 1;
}

const TIMEOUT_MS = 8000;
const loading: Record<string, Promise<Part | null> | undefined> = {};

export const registered = <T extends Part>(w: Window, key: string, fn: keyof T): T | null => {
  const p = (w as unknown as Record<string, T | undefined>)[key];
  return p && p.v === 1 && typeof p[fn] === "function" ? p : null;
};

/** `file` and `sri` come from the build; without them (in tests) nothing is fetched. */
export function loadPart<T extends Part>(w: Window, base: string, key: string, fn: keyof T, file?: string, sri?: string): Promise<T | null> {
  const ready = registered<T>(w, key, fn);
  if (ready) return Promise.resolve(ready);
  if (!file || !sri) return Promise.resolve(null);
  return (loading[key] ??= new Promise<Part | null>((resolve) => {
    const doc = w.document;
    const s = doc.createElement("script");
    let timer = 0;
    const done = (loaded: boolean) => {
      w.clearTimeout(timer);
      s.onload = s.onerror = null;
      const part = loaded ? registered<T>(w, key, fn) : null;
      if (!part) s.remove();
      // Once registered, later calls find the part on window. After a failure a later campaign may try again.
      loading[key] = undefined;
      resolve(part);
    };
    timer = w.setTimeout(() => done(false), TIMEOUT_MS);
    s.onload = () => done(true);
    s.onerror = () => done(false);
    s.async = true;
    s.crossOrigin = "anonymous";
    s.integrity = sri;
    s.src = `${base}/${file}`;
    (doc.head ?? doc.documentElement).append(s);
  })) as Promise<T | null>;
}

/**
 * Loads a part, then lets `use` start it. Returns a function that stops it,
 * or makes sure it never starts if it has not arrived yet. A part that throws
 * is ignored, so the rest of the campaign stays.
 */
export function withPart<T extends Part>(load: Promise<T | null>, use: (part: T) => () => void): () => void {
  let undo: (() => void) | null = null;
  let gone = false;
  load
    .then((part) => {
      if (!gone && part) undo = use(part);
    })
    .catch(() => {});
  return () => {
    gone = true;
    undo?.();
  };
}
