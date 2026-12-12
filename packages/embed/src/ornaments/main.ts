import { mount } from "./engine";
import { swapLogo } from "./logo";
import { ENGINE_KEY, type OrnamentEngine } from "./types";

// Entry of ornaments.<hash>.js. theme.js loads this file only for themes with
// ornaments or a logo swap, then calls mount() or swapLogo() for each campaign it shows.
const engine: OrnamentEngine = { v: 1, mount, swapLogo };
(window as unknown as Record<string, unknown>)[ENGINE_KEY] ??= engine;
