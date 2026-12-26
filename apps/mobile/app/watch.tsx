import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Text } from "react-native-paper";

import { describeError } from "../features/diagnostics/errors";
import { WatchSettingsScreen } from "../features/watch/screen";
import {
  defaultWatchSettings,
  loadWatchSettings,
  saveWatchSettings,
  type WatchSettings,
} from "../features/watch/settings";
import { openMobileDatabase } from "../platform/database-open";
import { useAnnouncedState } from "../features/feedback/notice";
import { LinkButton } from "../features/feedback/link-button";

export default function WatchRoute() {
  const [settings, setSettings] = useState<WatchSettings>(defaultWatchSettings);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useAnnouncedState("", "error");

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const loaded = await loadWatchSettings(await openMobileDatabase());
        if (mounted) {
          setSettings(loaded);
          setReady(true);
        }
      } catch (cause) {
        if (!mounted) return;
        setError(
          describeError(cause, {
            operation: "Open Apple Watch settings",
            recovery: "Go back and open Apple Watch again.",
          }),
        );
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const change = (next: WatchSettings) => {
    setSettings(next);
    setBusy(true);
    setError("");
    void (async () => {
      try {
        setSettings(await saveWatchSettings(await openMobileDatabase(), next));
      } catch (cause) {
        setError(
          describeError(cause, {
            operation: "Save Apple Watch settings",
            recovery: "Try the switch again.",
          }),
        );
      } finally {
        setBusy(false);
      }
    })();
  };

  if (!ready && !error)
    return (
      <View style={{ padding: 24 }}>
        <ActivityIndicator accessibilityLabel="Loading Apple Watch settings" />
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      <LinkButton href="/chat?panel=connections" label="Back to settings">
        Back to settings
      </LinkButton>
      {error ? (
        <Text accessibilityRole="alert" style={{ paddingHorizontal: 16 }}>
          {error}
        </Text>
      ) : null}
      <WatchSettingsScreen settings={settings} busy={busy} onChange={change} />
    </View>
  );
}
