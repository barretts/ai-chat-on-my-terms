import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { Icon, Portal, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { toneOf, type NoticeTone } from "./tone";

export { toneOf, type NoticeTone } from "./tone";
import {
  blockedPressMessage,
  noteActivity,
  onBlockedPress,
  unwiredPressMessage,
} from "@locallab/ui-native-primitives";

/**
 * One in-view place for the result of an action.
 *
 * Screens used to write results into a line of text at the end of a long page,
 * where the person who tapped could not see it. `notify` shows the same words
 * pinned at the top of the screen, above sheets and dialogs. Success and
 * information fade after a few seconds; an error stays until it is dismissed.
 */

export interface Notice {
  readonly id: number;
  readonly text: string;
  readonly tone: NoticeTone;
}

let current: Notice | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: Notice | null) {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Shows `text` in view. Safe to call from anywhere, including catch blocks. */
export function notify(text: string, tone?: NoticeTone): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  noteActivity();
  publish({ id: nextId++, text: trimmed, tone: tone ?? toneOf(trimmed) });
}

/** Reports a failed action in view. `action` says what was being attempted. */
export function notifyFailure(action: string, error?: unknown): void {
  const detail =
    error instanceof Error && error.message
      ? error.message
      : typeof error === "string" && error
        ? error
        : "";
  notify(
    detail ? `${action} failed: ${detail}` : `${action} failed. Try again.`,
    "error",
  );
}

/**
 * For a control whose feature is not built. Says so in view instead of doing
 * nothing; `needed` names the work that would make the control real.
 */
export function notifyTodo(needed: string): void {
  notify(`TODO: ${needed}`, "todo");
}

/** For an optional callback the parent did not supply: say so, in view. */
export function notifyUnwired(label: string): void {
  notify(unwiredPressMessage(label), "todo");
}

export function dismissNotice(): void {
  if (current) publish(null);
}

/** For tests and for screens that want to read the notice. */
export function currentNotice(): Notice | null {
  return current;
}

const MOUNT_GRACE_MS = 2000;

/**
 * Mirrors a screen's status line into the in-view notice whenever it changes
 * to new, non-empty text. The line itself stays where it was on the page.
 *
 * Text that arrives while the screen is still opening is a loaded state, not
 * the result of a tap, so it is left on the page and not announced.
 */
export function useAnnounce(
  message: string | null | undefined,
  tone?: NoticeTone,
): void {
  const seen = useRef<string | null | undefined>(message);
  const mountedAt = useRef(Date.now());
  useEffect(() => {
    if (message === seen.current) return;
    seen.current = message;
    if (!message) return;
    if (Date.now() - mountedAt.current < MOUNT_GRACE_MS && tone !== "error")
      return;
    notify(message, tone);
  }, [message, tone]);
}

/**
 * `useState` for a screen's status or error line that also shows the text in
 * view each time it is set, including when the same words are set again
 * (tapping Copy twice must answer twice). The line on the page is unchanged.
 */
export function useAnnouncedState(
  initial: string | (() => string),
  tone?: NoticeTone,
): [string, Dispatch<SetStateAction<string>>];
export function useAnnouncedState<T extends string | null | undefined>(
  initial: T | (() => T),
  tone?: NoticeTone,
): [T, Dispatch<SetStateAction<T>>];
export function useAnnouncedState<T extends string | null | undefined>(
  initial: T | (() => T),
  tone?: NoticeTone,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initial);
  const seen = useRef<T>(value);
  const mountedAt = useRef(Date.now());
  const announce = useCallback(
    (text: T) => {
      if (!text) return;
      if (Date.now() - mountedAt.current < MOUNT_GRACE_MS && tone !== "error")
        return;
      notify(text, tone);
    },
    [tone],
  );
  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      if (typeof next === "function") {
        setValue(next);
        return;
      }
      seen.current = next;
      setValue(next);
      announce(next);
    },
    [announce],
  );
  useEffect(() => {
    if (value === seen.current) return;
    seen.current = value;
    announce(value);
  }, [value, announce]);
  return [value, set];
}

let netInstalled = false;

/**
 * Last line of defence: an action whose promise rejects with nobody listening
 * used to fail without a trace on screen. Report it in view instead.
 */
export function installFailureNet(): void {
  if (netInstalled) return;
  netInstalled = true;
  const report = (cause: unknown) => {
    const name = cause instanceof Error ? cause.name : "";
    // Stopping a reply or leaving a screen aborts work on purpose.
    if (name === "AbortError" || name === "CancellationError") return;
    console.warn("Unhandled promise rejection", cause);
    notifyFailure("That action", cause);
  };
  const hermes = (
    globalThis as {
      HermesInternal?: {
        enablePromiseRejectionTracker?: (options: {
          allRejections: boolean;
          onUnhandled: (id: number, cause: unknown) => void;
        }) => void;
      };
    }
  ).HermesInternal;
  if (hermes?.enablePromiseRejectionTracker) {
    hermes.enablePromiseRejectionTracker({
      allRejections: true,
      onUnhandled: (_id, cause) => report(cause),
    });
    return;
  }
  const target = globalThis as {
    addEventListener?: (
      type: string,
      listener: (event: { reason?: unknown }) => void,
    ) => void;
  };
  target.addEventListener?.("unhandledrejection", (event) =>
    report(event.reason),
  );
}

const HIDE_AFTER_MS = 4500;

/** Mounted once at the root; draws the current notice above everything. */
export function NoticeHost() {
  const notice = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!notice) return;
    AccessibilityInfo.announceForAccessibility(notice.text);
    if (notice.tone === "error" || notice.tone === "todo") return;
    const timer = setTimeout(() => {
      if (current?.id === notice.id) publish(null);
    }, HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(installFailureNet, []);
  useEffect(
    () =>
      onBlockedPress((label, reason) =>
        notify(
          blockedPressMessage(label, reason),
          reason?.startsWith("TODO") ? "todo" : "info",
        ),
      ),
    [],
  );

  if (!notice) return null;
  const problem = notice.tone === "error";
  const todo = notice.tone === "todo";
  const background = problem
    ? theme.colors.errorContainer
    : todo
      ? theme.colors.tertiaryContainer
      : theme.colors.inverseSurface;
  const foreground = problem
    ? theme.colors.onErrorContainer
    : todo
      ? theme.colors.onTertiaryContainer
      : theme.colors.inverseOnSurface;
  return (
    <Portal>
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          top: insets.top + 8,
          left: 12,
          right: 12,
          alignItems: "center",
        }}
      >
        <Pressable
          key={notice.id}
          testID="app-notice"
          accessibilityRole="alert"
          accessibilityLiveRegion={problem ? "assertive" : "polite"}
          accessibilityLabel={`${notice.text.replace(/[.!?]+$/, "")}. Tap to dismiss.`}
          onPress={dismissNotice}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            maxWidth: 560,
            width: "100%",
            minHeight: 48,
            paddingVertical: 10,
            paddingHorizontal: 14,
            borderRadius: theme.roundness > 0 ? 14 : 0,
            borderWidth: 1,
            borderColor: foreground,
            backgroundColor: background,
            opacity: pressed ? 0.8 : 1,
            shadowColor: "#000000",
            shadowOpacity: 0.25,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 },
            elevation: 6,
          })}
        >
          <Icon
            source={
              problem
                ? "alert-circle-outline"
                : todo
                  ? "wrench-outline"
                  : notice.tone === "success"
                    ? "check-circle-outline"
                    : "information-outline"
            }
            size={22}
            color={foreground}
          />
          <Text
            selectable
            variant="bodyMedium"
            style={{ flex: 1, color: foreground }}
          >
            {notice.text}
          </Text>
          <Icon source="close" size={18} color={foreground} />
        </Pressable>
      </View>
    </Portal>
  );
}
