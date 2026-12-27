import { traceLog } from "../../../features/diagnostics/trace-log";
import { liveActivityEnabled } from "../../../features/live-activity/preference";
import { mobileSpeech } from "../../../platform/speech";
import { type ChatRuntime } from "../../runtime/create";
import { type DictationController } from "../dictation";
import { ForegroundRunAdmission } from "../foreground";
import { type ChatActivity } from "../session/activity";
import { type RefObject, useEffect } from "react";
import { AppState } from "react-native";

export interface UseBackgroundingInput {
  liveRuntime: RefObject<ChatRuntime | null>;
  dictation: DictationController;
  foregroundAdmission: ForegroundRunAdmission;
  activity: ChatActivity;
}

/** What happens when the app leaves the foreground and returns: speech and the microphone stop, and a reply either continues under a Live Activity or is suspended. */
export function useBackgrounding(input: UseBackgroundingInput) {
  const { liveRuntime, dictation, foregroundAdmission, activity } = input;
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        liveRuntime.current?.lifecycle.noteForeground();
        return;
      }
      void mobileSpeech.stop().catch((cause) => {
        traceLog.event("Suspend voice playback", "failed", {
          errorName: cause instanceof Error ? cause.name : "Error",
        });
      });
      // Backgrounding releases the microphone before anything else runs.
      dictation.cancel();
      if (!liveActivityEnabled()) foregroundAdmission.suspend();
      const currentRuntime = liveRuntime.current;
      if (!currentRuntime) return;
      void currentRuntime.identities.memoryExtraction
        .cancelPending({ waitForResources: false })
        .catch((cause) => {
          traceLog.event("Suspend memory extraction", "failed", {
            errorName: cause instanceof Error ? cause.name : "Error",
          });
        });
      const active = activity.run;
      if (active) {
        if (liveActivityEnabled()) {
          void currentRuntime.lifecycle
            .continueAfterBackground(active.runId)
            .catch((cause) => {
              traceLog.event("Continue response in background", "failed", {
                errorName: cause instanceof Error ? cause.name : "Error",
              });
            });
        } else {
          void active.stop().catch((cause) => {
            traceLog.event("Suspend response", "failed", {
              errorName: cause instanceof Error ? cause.name : "Error",
            });
          });
          void currentRuntime.lifecycle.suspend(active.runId).catch((cause) => {
            traceLog.event("Save suspended response", "failed", {
              errorName: cause instanceof Error ? cause.name : "Error",
            });
            void active.stop().catch((stopCause) => {
              traceLog.event("Stop suspended response", "failed", {
                errorName:
                  stopCause instanceof Error ? stopCause.name : "Error",
              });
            });
          });
        }
      }
    });
    return () => subscription.remove();
  }, []);
  return {};
}
