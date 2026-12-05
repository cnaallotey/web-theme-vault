import { ENGINE_KEY, type OrnamentEngine } from "./ornaments/types";

// Set by scripts/build.mjs: the engine's hashed file name and its SRI hash.
// Not defined in tests, where an engine is put on window directly.
declare const __ORNAMENTS_FILE__: string;
declare const __ORNAMENTS_SRI__: string;

const TIMEOUT_MS = 8000;
let loading: Promise<OrnamentEngine | null> | null = null;

const registered = (w: Window): OrnamentEngine | null => {
  const e = (w as unknown as Record<string, OrnamentEngine | undefined>)[ENGINE_KEY];
  return e && e.v === 1 && typeof e.mount === "function" ? e : null;
};

/**
 * Loads the ornament engine once per page, from the same origin as theme.js,
 * with Subresource Integrity. Resolves to null if it cannot be loaded (blocked
 * by the site's CSP, offline, timed out): the rest of the theme still shows.
 */
export function loadOrnamentEngine(w: Window, base: string): Promise<OrnamentEngine | null> {
  const ready = registered(w);
  if (ready) return Promise.resolve(ready);
  if (typeof __ORNAMENTS_FILE__ === "undefined") return Promise.resolve(null);
  loading ??= new Promise<OrnamentEngine | null>((resolve) => {
    const doc = w.document;
    const s = doc.createElement("script");
    let timer = 0;
    const done = (loaded: boolean) => {
      w.clearTimeout(timer);
      s.onload = s.onerror = null;
      const engine = loaded ? registered(w) : null;
      if (!engine) s.remove();
      // Once registered, later calls find the engine on window. After a failure a later campaign may try again.
      loading = null;
      resolve(engine);
    };
    timer = w.setTimeout(() => done(false), TIMEOUT_MS);
    s.onload = () => done(true);
    s.onerror = () => done(false);
    s.async = true;
    s.crossOrigin = "anonymous";
    s.integrity = __ORNAMENTS_SRI__;
    s.src = `${base}/${__ORNAMENTS_FILE__}`;
    (doc.head ?? doc.documentElement).append(s);
  });
  return loading;
}
