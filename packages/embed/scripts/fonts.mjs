// The web font files theme.js may load, copied into dist/fonts at build time.
// Keys match the web fonts in packages/shared/src/fonts.ts (a test checks it).
// Latin subset only; all fonts are open-licence (OFL or Apache 2.0).
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Finds a font package's files folder the way Node looks up packages: in the
// nearest node_modules, walking up (npm workspaces put them at the root).
// These are data files, never loaded as code.
const here = dirname(fileURLToPath(import.meta.url));
function dir(pkg) {
  for (let at = here; ; at = dirname(at)) {
    const files = join(at, "node_modules", pkg, "files");
    if (existsSync(files)) return files;
    if (dirname(at) === at) throw new Error(`Font package ${pkg} is not installed. Run npm install.`);
  }
}
const variable = (name, file = "wght") => ({ var: join(dir(`@fontsource-variable/${name}`), `${name}-latin-${file}-normal.woff2`) });
const fixed = (name, ...weights) => Object.fromEntries(weights.map((w) => [w, join(dir(`@fontsource/${name}`), `${name}-latin-${w}-normal.woff2`)]));

export const FONT_FILES = {
  figtree: variable("figtree"),
  "space-grotesk": variable("space-grotesk"),
  "baloo-2": variable("baloo-2"),
  fraunces: variable("fraunces"),
  "playfair-display": variable("playfair-display"),
  "dm-serif-display": fixed("dm-serif-display", "400"),
  "bebas-neue": fixed("bebas-neue", "400"),
  "mountains-of-christmas": fixed("mountains-of-christmas", "400", "700"),
  lobster: fixed("lobster", "400"),
  pacifico: fixed("pacifico", "400"),
  caveat: variable("caveat"),
  "shantell-sans": variable("shantell-sans"),
};
