/**
 * Dead-tap detector, for automated walks of the app.
 *
 * Every control in the app is one of this package's primitives, so the app
 * itself can watch each press and ask: did anything follow? A press that is
 * followed by no change on screen within the window is recorded as dead.
 *
 * It is off unless a test turns it on (see `enableTapAudit`), and costs one
 * boolean check per press when off.
 *
 * "Anything followed" is measured on the web by DOM mutations, which is how
 * the Playwright walk in `tests/ui/dead-taps.spec.ts` uses it. On a phone
 * there is no DOM; the app calls `noteActivity` from its notice and from a
 * React `Profiler` at the root, which only reports in development builds.
 */

export interface DeadTap {
  /** The control's accessibility label, or its text. */
  readonly label: string;
  /** Which primitive was pressed. */
  readonly kind: string;
  /** Where the app was (web: path and query). */
  readonly where: string;
}

interface AuditState {
  readonly dead: DeadTap[];
  presses: number;
  /** Presses still inside their window. */
  pending: number;
  reset(): void;
}

const WINDOW_MS = 1500;
/** The pressed control repainting itself (press dim, hover) is not a reaction. */
const OWN_REPAINT_MS = 500;

let enabled = false;
let activity = 0;
let pressedNode: unknown = null;
let pressedAt = 0;

const state: AuditState = {
  dead: [],
  presses: 0,
  pending: 0,
  reset() {
    state.dead.length = 0;
    state.presses = 0;
  },
};

interface DomNode {
  contains(other: unknown): boolean;
}
interface DomMutation {
  type: string;
  attributeName: string | null;
  target: unknown;
}
interface DomGlobals {
  document?: { body?: unknown };
  location?: { pathname: string; search: string };
  MutationObserver?: new (callback: (records: DomMutation[]) => void) => {
    observe(target: unknown, options: Record<string, boolean>): void;
  };
  open?: (...args: unknown[]) => unknown;
  __tapAudit?: AuditState;
  __LOCALLAB_TAP_AUDIT__?: boolean;
}

const dom = globalThis as unknown as DomGlobals;

function where(): string {
  return dom.location ? `${dom.location.pathname}${dom.location.search}` : "";
}

function isNode(value: unknown): value is DomNode {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as DomNode).contains === "function"
  );
}

/** Something visibly changed. Called by the app's notice and root profiler. */
export function noteActivity(): void {
  if (enabled) activity += 1;
}

export function tapAuditEnabled(): boolean {
  return enabled;
}

/** A test sets `globalThis.__LOCALLAB_TAP_AUDIT__ = true` before the app loads. */
export function tapAuditRequested(): boolean {
  return dom.__LOCALLAB_TAP_AUDIT__ === true;
}

/** Turns the detector on and publishes its results as `globalThis.__tapAudit`. */
export function enableTapAudit(): void {
  if (enabled) return;
  enabled = true;
  dom.__tapAudit = state;
  const body = dom.document?.body;
  if (body && dom.MutationObserver) {
    new dom.MutationObserver((records) => {
      const ownRepaint = Date.now() - pressedAt < OWN_REPAINT_MS;
      for (const record of records) {
        const cosmetic =
          record.type === "attributes" &&
          (record.attributeName === "style" ||
            record.attributeName === "class");
        if (
          cosmetic &&
          ownRepaint &&
          isNode(pressedNode) &&
          pressedNode.contains(record.target)
        )
          continue;
        activity += 1;
      }
    }).observe(body, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
  }
  // Opening a link in a new tab changes nothing on this page, but it reacted.
  const open = dom.open;
  if (typeof open === "function")
    dom.open = (...args: unknown[]) => {
      activity += 1;
      return open.apply(dom, args);
    };
}

/** Records one press and, after the window, whether anything followed. */
export function auditPress(label: string, kind: string, event?: unknown): void {
  if (!enabled) return;
  const source = event as
    | { currentTarget?: unknown; target?: unknown }
    | undefined;
  pressedNode = source?.currentTarget ?? source?.target ?? null;
  pressedAt = Date.now();
  const mark = activity;
  const place = where();
  state.presses += 1;
  state.pending += 1;
  setTimeout(() => {
    state.pending -= 1;
    // A press that navigated away reacted, even if the new page is quiet.
    if (activity === mark && where() === place) {
      const entry = { label: label.trim(), kind, where: place };
      state.dead.push(entry);
      console.warn("Dead tap", entry);
    }
  }, WINDOW_MS);
}

/**
 * Wraps a press handler so the press is audited. Returns the handler untouched
 * when the detector is off, so normal builds pay nothing.
 */
export function withTapAudit<Args extends unknown[], Result>(
  label: string,
  kind: string,
  handler: ((...args: Args) => Result) | null | undefined,
): ((...args: Args) => Result) | null | undefined {
  if (!enabled || !handler) return handler;
  return (...args: Args) => {
    auditPress(label, kind, args[0]);
    return handler(...args);
  };
}
