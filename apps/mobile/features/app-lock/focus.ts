/**
 * "Take me to App Lock." The Settings row asks; Chat Settings, which holds the
 * App Lock section, scrolls to it. A request made before that page is laid out
 * waits until it is.
 */

let pending = false;
const listeners = new Set<() => void>();

export function requestAppLockFocus(): void {
  pending = true;
  for (const listener of listeners) listener();
}

/** True once per request; the caller that gets true does the scrolling. */
export function takeAppLockFocus(): boolean {
  const had = pending;
  pending = false;
  return had;
}

export function onAppLockFocus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
