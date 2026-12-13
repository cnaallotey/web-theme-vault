import { loadPart } from "./lazy";
import { PICKER_KEY, SCAN_KEY, type PickerPart } from "./picker/types";

// Set by scripts/build.mjs. Not defined in tests, where the parts are put on window directly.
declare const __PICKER_FILE__: string;
declare const __PICKER_SRI__: string;
declare const __SCAN_FILE__: string;
declare const __SCAN_SRI__: string;

/** The click-to-pick bar, or the scan bar (Dec 12), loaded only on a preview link opened for one. See lazy.ts. */
export const loadPicker = (w: Window, base: string, scan: boolean): Promise<PickerPart | null> =>
  scan
    ? typeof __SCAN_FILE__ === "undefined"
      ? loadPart<PickerPart>(w, base, SCAN_KEY, "start")
      : loadPart<PickerPart>(w, base, SCAN_KEY, "start", __SCAN_FILE__, __SCAN_SRI__)
    : typeof __PICKER_FILE__ === "undefined"
      ? loadPart<PickerPart>(w, base, PICKER_KEY, "start")
      : loadPart<PickerPart>(w, base, PICKER_KEY, "start", __PICKER_FILE__, __PICKER_SRI__);
