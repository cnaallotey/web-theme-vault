import { startParticles } from "../particles";
import { EFFECTS_KEY, type Effects } from "./types";

// Entry of effects.<hash>.js. theme.js loads this file only for themes with an
// effect, and never for visitors who prefer reduced motion.
const effects: Effects = { v: 1, start: startParticles };
(window as unknown as Record<string, unknown>)[EFFECTS_KEY] ??= effects;
