import { mountFooter, mountHero, type Mounted } from "./hero";
import { mountIsland, mountLandscape, mountSky } from "./vistas";

export type Vista = "sky" | "hero" | "island" | "landscape" | "footer";

/** Starts one scene on a canvas and returns how to stop it. */
export function mount(kind: Vista, canvas: HTMLCanvasElement, anchor?: HTMLElement | null): Mounted {
  switch (kind) {
    case "sky":
      return mountSky(canvas);
    case "hero":
      return mountHero(canvas, anchor ?? canvas);
    case "island":
      return mountIsland(canvas);
    case "landscape":
      return mountLandscape(canvas);
    case "footer":
      return mountFooter(canvas);
  }
}
