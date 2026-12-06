import { loadPart } from "./lazy";
import { POPUP_KEY, type PopupPart } from "./popup/types";

// Set by scripts/build.mjs. Not defined in tests, where the popup is put on window directly.
declare const __POPUP_FILE__: string;
declare const __POPUP_SRI__: string;

/** The popup, loaded only for themes with one. See lazy.ts. */
export const loadPopup = (w: Window, base: string): Promise<PopupPart | null> =>
  typeof __POPUP_FILE__ === "undefined"
    ? loadPart<PopupPart>(w, base, POPUP_KEY, "show")
    : loadPart<PopupPart>(w, base, POPUP_KEY, "show", __POPUP_FILE__, __POPUP_SRI__);
