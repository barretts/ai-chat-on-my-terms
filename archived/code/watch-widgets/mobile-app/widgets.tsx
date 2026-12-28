import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Text } from "react-native-paper";

import { describeError } from "../features/diagnostics/errors";
import { WidgetSettingsScreen } from "../features/widgets-ios/screen";
import { createWidgetSnapshotPublisher } from "../features/widgets-ios/snapshot-publisher";
import {
  loadWidgetPrompts,
  noteWidgetRefresh,
  republishStoredWidgets,
  saveWidgetPrompt,
  widgetBackgroundAvailable,
  widgetPageCopy,
  type WidgetKind,
  type WidgetSlots,
} from "../features/widgets-ios/prompts";
import { openMobileDatabase } from "../platform/database-open";
import { useAnnouncedState } from "../features/feedback/notice";
import { LinkButton } from "../features/feedback/link-button";

const EMPTY: WidgetSlots = {
  background: {
    kind: "background",
    prompt: "",
    result: null,
    refreshedAt: null,
  },
  news: { kind: "news", prompt: "", result: null, refreshedAt: null },
};

export default function WidgetsRoute() {
  const [slots, setSlots] = useState<WidgetSlots>(EMPTY);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useAnnouncedState("");
  const [error, setError] = useAnnouncedState("", "error");

  const reload = useCallback(async () => {
    const db = await openMobileDatabase();
    const publisher = createWidgetSnapshotPublisher({});
    await republishStoredWidgets(db, publisher);
    setSlots(await loadWidgetPrompts(db));
    setReady(true);
  }, []);

  useEffect(() => {
    let mounted = true;
    void reload().catch((cause: unknown) => {
      if (!mounted) return;
      setError(
        describeError(cause, {
          operation: "Open widget settings",
          recovery: "Go back and open Widget Settings again.",
        }),
      );
    });
    return () => {
      mounted = false;
    };
  }, [reload]);

  const save = (kind: WidgetKind, prompt: string) => {
    setBusy(true);
    setError("");
    setStatus("");
    void (async () => {
      try {
        const db = await openMobileDatabase();
        await saveWidgetPrompt(db, kind, prompt);
        await republishStoredWidgets(db, createWidgetSnapshotPublisher({}));
        setSlots(await loadWidgetPrompts(db));
        setStatus("Saved on this device.");
      } catch (cause) {
        setError(
          describeError(cause, {
            operation: "Save widget prompt",
            recovery: "Try Save again.",
          }),
        );
      } finally {
        setBusy(false);
      }
    })();
  };

  const refreshNews = () => {
    setBusy(true);
    setError("");
    setStatus("");
    void (async () => {
      try {
        const db = await openMobileDatabase();
        await noteWidgetRefresh(db, "news");
        setSlots(await loadWidgetPrompts(db));
        setStatus("The widget updates when the app is opened.");
      } catch (cause) {
        setError(
          describeError(cause, {
            operation: "Refresh the news widget",
            recovery: "Try Refresh again.",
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
        <ActivityIndicator accessibilityLabel="Loading widgets" />
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      <LinkButton href="/chat?panel=connections" label="Back to settings">
        Back to settings
      </LinkButton>
      <WidgetSettingsScreen
        slots={slots}
        copy={widgetPageCopy(widgetBackgroundAvailable())}
        busy={busy}
        status={status}
        error={error}
        onSave={save}
        onRefreshNews={refreshNews}
      />
    </View>
  );
}
