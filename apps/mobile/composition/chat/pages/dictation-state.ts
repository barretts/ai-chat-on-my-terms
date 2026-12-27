import { describeError } from "../../../features/diagnostics/errors";
import { traceLog } from "../../../features/diagnostics/trace-log";
import { mobileSpeech } from "../../../platform/speech";
import { dictationInput } from "../../audio/dictation-input";
import { type ChatRuntime } from "../../runtime/create";
import {
  DEFAULT_DICTATION_PREFERENCES,
  DictationController,
  type DictationPreferences,
} from "../dictation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Dictation for the open chat: the controller that owns the microphone,
 * whether the system recognizer is available, its languages, and the saved
 * dictation preferences.
 */
export function useDictationState(
  runtime: ChatRuntime | null,
  reportError: (message: string) => void,
) {
  const liveRuntime = useRef<ChatRuntime | null>(null);
  useEffect(() => {
    liveRuntime.current = runtime;
  }, [runtime]);
  const dictation = useMemo(
    () => new DictationController(dictationInput, mobileSpeech),
    [],
  );
  const [dictationPrefs, setDictationPrefs] = useState<DictationPreferences>(
    DEFAULT_DICTATION_PREFERENCES,
  );
  const dictationPrefsRef = useRef(dictationPrefs);
  dictationPrefsRef.current = dictationPrefs;
  const [dictationAvailability, setDictationAvailability] = useState<
    "ready" | "permission" | "unavailable" | "unknown"
  >("unknown");
  const [dictationLocales, setDictationLocales] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void dictationInput
      .getAvailability()
      .then((result) => {
        if (active)
          setDictationAvailability(result.ok ? result.value : "unavailable");
      })
      .catch((cause: unknown) => {
        if (active)
          reportError(
            describeError(cause, {
              operation: "Check dictation availability",
              recovery: "Dictation stays unavailable until you reopen chat.",
            }),
          );
      });
    void dictationInput
      .getLocales()
      .then((result) => {
        if (active && result.ok) setDictationLocales(result.value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!runtime) return;
    let active = true;
    void runtime.dictation
      .load()
      .then((stored) => {
        if (active && stored) setDictationPrefs(stored);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [runtime]);
  const saveDictationPrefs = useCallback(
    (update: Partial<DictationPreferences>) => {
      const next = { ...dictationPrefsRef.current, ...update };
      setDictationPrefs(next);
      const store = liveRuntime.current?.dictation;
      if (!store) return;
      void store.save(next).catch((cause: unknown) =>
        reportError(
          describeError(cause, {
            operation: "Save dictation preference",
            recovery:
              "Choose the option again to retry. It may reset after reopening the app.",
          }),
        ),
      );
    },
    [],
  );
  useEffect(
    () => () =>
      void dictation.dispose().catch((cause: unknown) => {
        traceLog.event("Close dictation session", "failed", {
          errorName: cause instanceof Error ? cause.name : "Error",
        });
      }),
    [dictation],
  );
  return {
    dictation,
    dictationPrefs,
    dictationPrefsRef,
    dictationAvailability,
    dictationLocales,
    saveDictationPrefs,
  };
}
