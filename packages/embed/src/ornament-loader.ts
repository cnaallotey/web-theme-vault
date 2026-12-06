import { loadPart } from "./lazy";
import { ENGINE_KEY, type OrnamentEngine } from "./ornaments/types";

// Set by scripts/build.mjs: the engine's hashed file name and its SRI hash.
// Not defined in tests, where an engine is put on window directly.
declare const __ORNAMENTS_FILE__: string;
declare const __ORNAMENTS_SRI__: string;

/** The ornament engine, loaded only for themes with ornaments. See lazy.ts. */
export const loadOrnamentEngine = (w: Window, base: string): Promise<OrnamentEngine | null> =>
  typeof __ORNAMENTS_FILE__ === "undefined"
    ? loadPart<OrnamentEngine>(w, base, ENGINE_KEY, "mount")
    : loadPart<OrnamentEngine>(w, base, ENGINE_KEY, "mount", __ORNAMENTS_FILE__, __ORNAMENTS_SRI__);
