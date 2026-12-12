import { showPopup } from "./popup";
import { POPUP_KEY, type PopupPart } from "./types";

// Entry of popup.<hash>.js. theme.js loads this file only for themes with a
// popup the visitor has not seen yet.
const part: PopupPart = { v: 1, show: showPopup };
(window as unknown as Record<string, unknown>)[POPUP_KEY] ??= part;
