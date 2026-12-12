import type { Ornament } from "@theme/shared";
import type { LogoOptions } from "./logo";

/**
 * The contract between theme.js and the separately loaded ornament engine
 * (ornaments.<hash>.js). The engine registers itself on window under
 * ENGINE_KEY; theme.js only ever calls `mount` and `swapLogo`.
 */

export const ENGINE_KEY = "__themePlatformOrnaments";

export interface MountOptions {
  win: Window;
  /** The campaign's Shadow DOM root. Everything the engine adds goes in here. */
  root: ShadowRoot;
  ornaments: Ornament[];
  /** Origin the art is served from, e.g. https://themejs-cdn.clientra.tech */
  assetBase: string;
  /** Ornaments stay, but nothing moves. */
  reduceMotion: boolean;
}

export interface OrnamentEngine {
  v: 1;
  /** Draws the ornaments and keeps them in place. Returns a function that removes every trace. */
  mount(o: MountOptions): () => void;
  /** Swaps the site's logo for the owner's picture (changed Dec 7). Returns a function that puts it back. */
  swapLogo(o: LogoOptions): () => void;
}
