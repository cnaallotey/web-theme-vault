import type { Particles } from "@theme/shared";

/**
 * The contract between theme.js and the separately loaded effects file
 * (effects.<hash>.js), which draws the particle effects. It registers itself
 * on window under EFFECTS_KEY; theme.js only ever calls `start`.
 */

export const EFFECTS_KEY = "__themePlatformEffects";

export interface Effects {
  v: 1;
  /** Starts an effect in the campaign's Shadow DOM, or inside `box` (the banner). Returns a function that removes it. */
  start(root: ShadowRoot, p: Particles, w: Window, box?: HTMLElement): () => void;
}
