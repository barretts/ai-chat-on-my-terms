import { useState } from "react";
import { Linking } from "react-native";
import { router } from "expo-router";
import { ShortcutsScreen } from "../features/shortcuts/screen";
import { writeClipboardMarkdown } from "../platform/clipboard";
import { useAnnouncedState } from "../features/feedback/notice";

export default function ShortcutsRoute() {
  const [notice, setNotice] = useAnnouncedState("");
  return (
    <ShortcutsScreen
      notice={notice}
      onClose={() =>
        router.canGoBack() ? router.back() : router.replace("/chat")
      }
      onCopy={async (url) => {
        try {
          await writeClipboardMarkdown(url);
          setNotice("Copied.");
        } catch (error) {
          setNotice(
            error instanceof Error ? error.message : "Could not copy that URL.",
          );
        }
      }}
      onOpen={(url) => {
        void Linking.openURL(url).catch(() => {
          setNotice("Could not open that link.");
        });
      }}
    />
  );
}
