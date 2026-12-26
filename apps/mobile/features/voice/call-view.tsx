import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import {
  CALL_PROMPT,
  VOICE_SETUP_ACTIONS,
  VOICE_SETUP_BODY,
  VOICE_SETUP_TITLE,
  callScreenCopy,
  createVoiceCall,
  type CallEar,
  type VoiceCall,
} from "./call";
import { Tappable } from "@locallab/ui-native-primitives";

export function VoiceSetupSheet(props: {
  kokoroReady: boolean;
  onNotNow: () => void;
  onContinue: () => void;
  onVoiceSettings: () => void;
}) {
  return (
    <View accessibilityRole="summary" testID="voice-setup" style={styles.setup}>
      <Text accessibilityRole="header" variant="titleMedium">
        {VOICE_SETUP_TITLE}
      </Text>
      <Text>{VOICE_SETUP_BODY}</Text>
      {props.kokoroReady ? <Text>Kokoro Ready</Text> : null}
      <View style={styles.actions}>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={VOICE_SETUP_ACTIONS[0]}
          onPress={props.onNotNow}
          testID="voice-setup-not-now"
        >
          <Text>{VOICE_SETUP_ACTIONS[0]}</Text>
        </Tappable>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={VOICE_SETUP_ACTIONS[1]}
          onPress={props.onContinue}
          testID="voice-setup-continue"
        >
          <Text>{VOICE_SETUP_ACTIONS[1]}</Text>
        </Tappable>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={VOICE_SETUP_ACTIONS[2]}
          onPress={props.onVoiceSettings}
          testID="voice-setup-settings"
        >
          <Text>{VOICE_SETUP_ACTIONS[2]}</Text>
        </Tappable>
      </View>
    </View>
  );
}

export function VoiceCallScreen(props: {
  conversationId: string;
  silenceMs: number;
  limitMs: number;
  autoSend: boolean;
  continuous: boolean;
  rate: number;
  listen: CallEar["listen"];
  read: (text: string, rate: number) => Promise<void>;
  reply: (text: string) => Promise<string>;
  onClose: (result: { conversationId: string; transcriptKept: true }) => void;
  /** Set when listening could not start; replaces the "listening" line. */
  problem?: string;
}) {
  const copy = callScreenCopy();
  const [phase, setPhase] = useState<VoiceCall["phase"]>("listening");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const sessionRef = useRef<VoiceCall | null>(null);
  const readRef = useRef(props.read);
  const replyRef = useRef(props.reply);
  const listenRef = useRef(props.listen);
  readRef.current = props.read;
  replyRef.current = props.reply;
  listenRef.current = props.listen;

  useEffect(() => {
    const session = createVoiceCall({
      conversationId: props.conversationId,
      autoSend: props.autoSend,
      continuous: props.continuous,
      silenceMs: props.silenceMs,
      limitMs: props.limitMs,
      rate: props.rate,
      now: () => Date.now(),
      ear: { listen: (onPartial) => listenRef.current(onPartial) },
      read: (line, rate) => readRef.current(line, rate),
      reply: (line) => replyRef.current(line),
    });
    sessionRef.current = session;
    session.start();
    const timer = setInterval(() => {
      void session
        .tick(Date.now())
        .then(() => {
          setPhase(session.phase);
          setText(session.text);
        })
        .catch((cause: unknown) => {
          setError(
            cause instanceof Error ? cause.message : "Voice call failed.",
          );
        });
    }, 200);
    return () => {
      clearInterval(timer);
      session.close();
    };
  }, [
    props.autoSend,
    props.continuous,
    props.conversationId,
    props.limitMs,
    props.rate,
    props.silenceMs,
  ]);

  return (
    <View testID="voice-call" style={styles.call}>
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={copy.closeLabel}
        testID="voice-call-close"
        onPress={() => {
          const result = sessionRef.current?.close() ?? {
            conversationId: props.conversationId,
            transcriptKept: true as const,
          };
          props.onClose(result);
        }}
        style={styles.close}
      >
        <Text>X</Text>
      </Tappable>
      {copy.showsMic ? (
        <View accessibilityLabel="Microphone" style={styles.mic}>
          <Text style={styles.micLabel}>Mic</Text>
        </View>
      ) : null}
      <Text variant="titleMedium">
        {phase === "reading"
          ? "Reading the reply"
          : props.problem
            ? "Not listening"
            : CALL_PROMPT}
      </Text>
      {text ? (
        <Text testID="voice-call-text" variant="bodyLarge">
          {text}
        </Text>
      ) : null}
      {phase === "holding" ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Send"
          testID="voice-call-send"
          onPress={() => {
            void sessionRef.current
              ?.send()
              .then(() => {
                const session = sessionRef.current;
                if (!session) return;
                setPhase(session.phase);
                setText(session.text);
              })
              .catch((cause: unknown) => {
                setError(
                  cause instanceof Error ? cause.message : "Voice call failed.",
                );
              });
          }}
          style={styles.send}
        >
          <Text>Send</Text>
        </Tappable>
      ) : null}
      {error ? <Text>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  setup: { gap: 12, padding: 16 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  call: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
    padding: 24,
  },
  close: { position: "absolute", top: 16, left: 16, padding: 12 },
  mic: {
    width: 160,
    height: 160,
    borderRadius: 80,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#b42318",
  },
  micLabel: { color: "#ffffff", fontSize: 22 },
  send: { paddingHorizontal: 20, paddingVertical: 12 },
});
