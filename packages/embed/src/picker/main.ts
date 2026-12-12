import { startPicker } from "./picker";
import { PICKER_KEY, type PickerPart } from "./types";

// Entry of picker.<hash>.js. theme.js loads this file only on a preview link opened for click-to-pick.
const part: PickerPart = { v: 1, start: startPicker };
(window as unknown as Record<string, unknown>)[PICKER_KEY] ??= part;
