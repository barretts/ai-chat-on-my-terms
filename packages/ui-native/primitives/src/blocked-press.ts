/**
 * A disabled control still answers a tap: it says why it cannot be used.
 *
 * The primitives do not know how the app shows messages, so the app registers
 * one listener (its in-view notice) and every primitive reports through it.
 */

export type BlockedPressListener = (label: string, reason?: string) => void;

let listener: BlockedPressListener | null = null;

/** Called once by the app. Returns a function that removes the listener. */
export function onBlockedPress(next: BlockedPressListener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}

/** Reports a tap on a disabled control. `reason` is the caller's own words. */
export function reportBlockedPress(label: string, reason?: string): void {
  listener?.(label.trim(), reason?.trim() || undefined);
}

/** The sentence shown when the caller gave no reason of its own. */
export function blockedPressMessage(label: string, reason?: string): string {
  if (reason) return reason;
  return label
    ? `“${label}” can’t be used right now.`
    : "This can’t be used right now.";
}

/** The sentence for a control that was given nothing to do. */
export function unwiredPressMessage(label: string): string {
  return `TODO: ${label ? `“${label}”` : "this control"} is not connected to anything yet. Needed: give it an action, or remove it.`;
}
