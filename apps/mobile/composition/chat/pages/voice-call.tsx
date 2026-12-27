import { resolveReadAloudTarget } from "../../../features/voice";
import { VoiceCallScreen } from "../../../features/voice/call-view";
import { whisperTranscription } from "../../../platform/whisper";
import { type useDictationState } from "./dictation-state";
import { useChatShell } from "./shell";
import { type useVoiceState } from "./voice-state";

type VoiceState = ReturnType<typeof useVoiceState>;

/** The voice call: listens, sends what was heard as a message, and reads the reply aloud. */
export function VoiceCallPage(props: {
  voice: VoiceState;
  /** The dictation controller, which owns the microphone when Whisper is not in use. */
  dictation: ReturnType<typeof useDictationState>["dictation"];
  /** Sends what was heard and resolves with the reply as plain text. */
  reply(text: string): Promise<string>;
}) {
  const { runtime, persona } = useChatShell();
  const { voicePrefs, voicePrefsRef, voiceError, setVoiceError } = props.voice;
  return (
    <VoiceCallScreen
      conversationId={runtime.conversationId}
      {...(voiceError ? { problem: voiceError } : {})}
      silenceMs={voicePrefs.silenceTimeoutMs}
      limitMs={voicePrefs.maxListeningMs}
      autoSend={voicePrefs.autoSend}
      continuous={voicePrefs.continuous}
      rate={(() => {
        const target = resolveReadAloudTarget(voicePrefs, persona ?? undefined);
        if (target.kind === "cloud") return target.speed;
        if (target.kind === "unbound") return voicePrefs.rate;
        return target.rate;
      })()}
      listen={(onPartial) => {
        let stopped = false;
        const prefsNow = voicePrefsRef.current;
        const whisperReady =
          prefsNow.hearing === "whisper" &&
          whisperTranscription
            .snapshot()
            .installedModelIds.some((id) => id.startsWith("whisper-"));
        if (whisperReady) {
          const controller = new AbortController();
          let handle: { stop(): void } | null = null;
          const pump = async () => {
            while (!stopped && !controller.signal.aborted) {
              const capture = await whisperTranscription.listen(
                controller.signal,
              );
              if (controller.signal.aborted) return;
              handle = capture.handle;
              const outcome = await capture.outcome;
              handle = null;
              if (outcome.ok && outcome.text)
                onPartial(
                  outcome.text,
                  Date.now() - voicePrefsRef.current.silenceTimeoutMs,
                );
              if (stopped || controller.signal.aborted) return;
            }
          };
          void pump();
          return {
            stop() {
              stopped = true;
              handle?.stop();
            },
          };
        }
        const pump = async () => {
          while (!stopped) {
            const outcome = await props.dictation.start(
              { onPartial },
              voicePrefsRef.current.recognitionLocale,
              { silenceTimeoutMs: 84_000, maxListeningMs: 300_000 },
            );
            // The call screen kept saying "I'm listening" after the
            // microphone or speech recognition was refused.
            if (!stopped && outcome.status === "error")
              setVoiceError(
                `Voice chat is not listening. ${outcome.message} Tap X to leave, then check microphone and speech recognition access in the Settings app.`,
              );
            if (stopped || outcome.status !== "final") return;
            if (outcome.text)
              onPartial(
                outcome.text,
                Date.now() - voicePrefsRef.current.silenceTimeoutMs,
              );
          }
        };
        void pump();
        return {
          stop() {
            stopped = true;
            props.dictation.cancel();
          },
        };
      }}
      read={async (text, rate) => {
        const target = resolveReadAloudTarget(
          { ...voicePrefsRef.current, rate },
          persona ?? undefined,
        );
        if (target.kind === "unbound" || target.kind === "pc")
          throw new Error(target.message);
        await runtime.voiceStudio.readAloud(
          target.kind === "cloud"
            ? { ...target, speed: rate }
            : { ...target, rate },
          text,
          voicePrefsRef.current.locale,
        );
      }}
      reply={props.reply}
      onClose={(result) => {
        if (result.conversationId === runtime.conversationId)
          props.voice.setVoiceRoute(null);
      }}
    />
  );
}
