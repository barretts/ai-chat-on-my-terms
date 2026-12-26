import { useEffect, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { Text } from "react-native-paper";
import { router, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { SHORTCUT_SCHEME } from "../../features/shortcuts/catalog";
import {
  handleShortcutUrl,
  shortcutUrlFromRoute,
  unexpectedShortcutParams,
  type ShortcutOutcome,
} from "../../features/shortcuts/handler";
import {
  createShortcutPorts,
  readVoiceOpen,
} from "../../features/shortcuts/runtime";
import { useAnnouncedState } from "../../features/feedback/notice";
import { Tappable } from "@locallab/ui-native-primitives";

export default function ShortcutActionRoute() {
  const params = useLocalSearchParams() as Record<
    string,
    string | string[] | undefined
  >;
  const incoming = Linking.useURL();
  const launch = incoming?.startsWith(`${SHORTCUT_SCHEME}://shortcut/`)
    ? incoming
    : null;
  const paramKey = JSON.stringify(params);
  const [outcome, setOutcome] = useState<ShortcutOutcome | null>(null);
  const [failure, setFailure] = useAnnouncedState("", "error");
  const [voicePrompt, setVoicePrompt] = useState("");

  useEffect(() => {
    let cancelled = false;
    const routeParams = JSON.parse(paramKey) as Record<
      string,
      string | string[] | undefined
    >;
    const apply = (url: string) => {
      setFailure("");
      void handleShortcutUrl(url, createShortcutPorts())
        .then((next) => {
          if (cancelled) return;
          setOutcome(next);
          setVoicePrompt(
            next.status === "done" && next.action === "voice"
              ? (readVoiceOpen()?.prompt ?? "")
              : "",
          );
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setFailure(
            error instanceof Error ? error.message : "The shortcut failed.",
          );
        });
    };
    if (launch) {
      apply(launch);
      return () => {
        cancelled = true;
      };
    }
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (unexpectedShortcutParams(routeParams)) {
        setOutcome({ status: "refused", reason: "malformed" });
        return;
      }
      apply(shortcutUrlFromRoute(routeParams));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [launch, paramKey]);

  const text =
    failure ||
    (outcome?.status === "refused"
      ? (outcome.text ?? "That shortcut URL could not be read.")
      : (outcome?.text ?? "Running shortcut…"));
  const opened =
    outcome?.status === "done" && outcome.modelPlace === "local"
      ? "Opened briefly for the on-device model."
      : "";

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Tappable
        accessibilityRole="button"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/chat")
        }
      >
        <Text>Back</Text>
      </Tappable>
      <Text accessibilityRole="header" variant="headlineSmall">
        Shortcut
      </Text>
      {failure ||
      outcome?.status === "search-off" ||
      outcome?.status === "refused" ? (
        <Text accessibilityRole="alert">{text}</Text>
      ) : (
        <Text selectable>{text}</Text>
      )}
      {voicePrompt ? <Text>{voicePrompt}</Text> : null}
      {opened ? <Text>{opened}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12 },
});
