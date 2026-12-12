import type { Popup } from "@theme/shared";

/**
 * The contract between theme.js and the separately loaded popup file
 * (popup.<hash>.js). It registers itself on window under POPUP_KEY; theme.js
 * only ever calls `show`.
 */

export const POPUP_KEY = "__themePlatformPopup";

export interface PopupOptions {
  win: Window;
  campaignId: string;
  popup: Popup;
  /** The Delivery Worker's origin, for the icon. */
  assetBase: string;
  /** Appears and leaves without moving. */
  reduceMotion: boolean;
  /** Called once, when the popup appears, so it can be remembered. */
  onShown: () => void;
  /** Click reports: "p" for the button, "c" for copying the promo code. */
  onEvent?: (e: "p" | "c") => void;
}

export interface PopupPart {
  v: 1;
  /** Waits for the trigger, then shows the popup. Returns a function that removes every trace. */
  show(o: PopupOptions): () => void;
}
