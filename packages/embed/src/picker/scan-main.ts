import { startScan } from "./scan-bar";
import { SCAN_KEY, type PickerPart } from "./types";

// Entry of scan.<hash>.js (Dec 12). theme.js loads this file only on a preview link opened for a scan.
const part: PickerPart = { v: 1, start: startScan };
(window as unknown as Record<string, unknown>)[SCAN_KEY] ??= part;
