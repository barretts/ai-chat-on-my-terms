import { useState } from "react";
import { Linking } from "react-native";
import { router } from "expo-router";
import { ShortcutsScreen } from "../features/shortcuts/screen";
import { writeClipboardMarkdown } from "../platform/clipboard";

export default function ShortcutsRoute() {
  const [notice, setNotice] = useState("");
  return (
    <ShortcutsScreen
      notice={notice}
      onClose={() => router.back()}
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
