/**
 * The contract between theme.js and the separately loaded picker file
 * (picker.<hash>.js), used only on a preview link opened from the dashboard
 * for click-to-pick. It registers itself on window under PICKER_KEY.
 */

export const PICKER_KEY = "__themePlatformPicker";
/** The scan for theme suggestions (scan.<hash>.js, Dec 12) uses the same contract under its own key. */
export const SCAN_KEY = "__themePlatformScan";

export interface PickerOptions {
  win: Window;
  /** The preview token: the dashboard must send it back before it is told anything. */
  token: string;
}

export interface PickerPart {
  v: 1;
  /** Shows the picker bar. Returns a function that removes every trace. */
  start(o: PickerOptions): () => void;
}
