import { loadPart } from "./lazy";
import { PICKER_KEY, type PickerPart } from "./picker/types";

// Set by scripts/build.mjs. Not defined in tests, where the picker is put on window directly.
declare const __PICKER_FILE__: string;
declare const __PICKER_SRI__: string;

/** The click-to-pick bar, loaded only on a preview link opened for picking. See lazy.ts. */
export const loadPicker = (w: Window, base: string): Promise<PickerPart | null> =>
  typeof __PICKER_FILE__ === "undefined"
    ? loadPart<PickerPart>(w, base, PICKER_KEY, "start")
    : loadPart<PickerPart>(w, base, PICKER_KEY, "start", __PICKER_FILE__, __PICKER_SRI__);
