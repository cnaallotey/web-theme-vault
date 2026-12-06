import { EFFECTS_KEY, type Effects } from "./effects/types";
import { loadPart } from "./lazy";

// Set by scripts/build.mjs. Not defined in tests, where the effects are put on window directly.
declare const __EFFECTS_FILE__: string;
declare const __EFFECTS_SRI__: string;

/** The particle effects, loaded only for themes with an effect. See lazy.ts. */
export const loadEffects = (w: Window, base: string): Promise<Effects | null> =>
  typeof __EFFECTS_FILE__ === "undefined"
    ? loadPart<Effects>(w, base, EFFECTS_KEY, "start")
    : loadPart<Effects>(w, base, EFFECTS_KEY, "start", __EFFECTS_FILE__, __EFFECTS_SRI__);
