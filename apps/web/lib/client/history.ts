/**
 * Undo and redo for the theme editor, as plain functions over an immutable
 * history so they can be tested without a browser.
 *
 * Edits that arrive close together (typing a word, dragging through a colour
 * picker) are merged into one step, so one undo takes back the whole gesture.
 */

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** When the present step was last changed; 0 means "start a new step next time". */
  at: number;
}

/** Edits closer together than this become one undo step. */
export const MERGE_MS = 700;
/** Undo steps kept. */
export const HISTORY_LIMIT = 100;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], at: 0 });

/** Records `next` as the current state. `mergeMs` 0 always makes a new step (imports, resets). */
export function record<T>(h: History<T>, next: T, now: number, mergeMs = MERGE_MS): History<T> {
  if (next === h.present) return h;
  if (h.at && now - h.at < mergeMs) return { ...h, present: next, future: [], at: now };
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [], at: mergeMs ? now : 0 };
}

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1]!, future: [h.present, ...h.future], at: 0 };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1), at: 0 };
}
