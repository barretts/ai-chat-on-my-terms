import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput, useTheme } from "react-native-paper";
import {
  NativeButton,
  NativeSurface,
  Tappable,
} from "@locallab/ui-native-primitives";
import { deleteLocalModel } from "../../platform/model-download";
import {
  ABOUT_YOU_LIMIT,
  ABOUT_YOU_NAME_LIMIT,
  clampCharacters,
  type AboutYou,
} from "./about";
import type { AnalyticsChart } from "./analytics";
import { DATA_COPY, type DataSection } from "./copy";
import {
  cleanTemporaryStorage,
  deleteSelectedStorage,
  formatBytes,
  listStorage,
  type StorageItem,
} from "./storage";
import { notify } from "../feedback/notice";

export function DataScreen(props: {
  section: DataSection | "all";
  about: AboutYou;
  onAbout: (next: AboutYou) => void;
  onSaveAbout: () => void;
  onClearAbout: () => void;
  items: readonly StorageItem[];
  onRemoveTemporary: (item: StorageItem) => Promise<void>;
  onDeleteOther: (item: StorageItem) => Promise<void>;
  onChanged: () => Promise<void>;
  onExport: () => void;
  onImport: () => void;
  chart: AnalyticsChart;
  status: string;
  error: string;
  busy: boolean;
  onError: (error: unknown) => void;
}) {
  const theme = useTheme();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const show = (section: DataSection) =>
    props.section === "all" || props.section === section;
  const visible = listStorage(props.items);
  const count = Array.from(props.about.blurb).length;
  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const removeSelected = async () => {
    try {
      await deleteSelectedStorage(
        visible,
        [...selected],
        deleteLocalModel,
        props.onDeleteOther,
      );
      setSelected(new Set());
      setConfirming(false);
      await props.onChanged();
    } catch (error) {
      props.onError(error);
    }
  };
  const clean = async () => {
    try {
      const run = cleanTemporaryStorage(props.items, props.onRemoveTemporary);
      const removed = await run;
      await props.onChanged();
      notify(
        removed.length === 0
          ? "There were no temporary files to remove."
          : `Removed ${removed.length} temporary ${removed.length === 1 ? "file" : "files"}.`,
        "success",
      );
    } catch (error) {
      props.onError(error);
    }
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
    >
      {props.error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>
          {props.error}
        </Text>
      ) : null}
      {props.status ? (
        <Text accessibilityLiveRegion="polite">{props.status}</Text>
      ) : null}
      {show("about-you") ? (
        <NativeSurface accessibilityLabel="About you" style={styles.card}>
          <Text accessibilityRole="header" variant="titleLarge">
            {DATA_COPY.aboutYou}
          </Text>
          <Text>{DATA_COPY.aboutIntro}</Text>
          <TextInput
            accessibilityLabel={DATA_COPY.yourName}
            label={DATA_COPY.yourName}
            mode="outlined"
            value={props.about.name}
            editable={!props.busy}
            onChangeText={(name) =>
              props.onAbout({
                ...props.about,
                name: clampCharacters(name, ABOUT_YOU_NAME_LIMIT),
              })
            }
          />
          <TextInput
            accessibilityLabel={DATA_COPY.aboutYou}
            label={DATA_COPY.aboutYou}
            mode="outlined"
            multiline
            value={props.about.blurb}
            editable={!props.busy}
            onChangeText={(blurb) =>
              props.onAbout({
                ...props.about,
                blurb: clampCharacters(blurb, ABOUT_YOU_LIMIT),
              })
            }
          />
          <Text accessibilityLiveRegion="polite">
            {count}/{ABOUT_YOU_LIMIT}
          </Text>
          <View style={styles.row}>
            <NativeButton
              accessibilityLabel={DATA_COPY.save}
              mode="contained"
              disabled={props.busy}
              onPress={props.onSaveAbout}
            >
              {DATA_COPY.save}
            </NativeButton>
            <NativeButton
              accessibilityLabel={DATA_COPY.clear}
              disabled={props.busy}
              onPress={props.onClearAbout}
            >
              {DATA_COPY.clear}
            </NativeButton>
          </View>
        </NativeSurface>
      ) : null}
      {show("storage") ? (
        <NativeSurface accessibilityLabel="Storage" style={styles.card}>
          <Text accessibilityRole="header" variant="titleLarge">
            Storage
          </Text>
          <Text>{DATA_COPY.storageIntro}</Text>
          {visible.length === 0 ? <Text>Nothing stored yet.</Text> : null}
          {visible.map((item) => {
            const checked = selected.has(item.id);
            return (
              <Tappable
                key={item.id}
                accessibilityRole="checkbox"
                accessibilityLabel={`${item.name}, ${item.kind}, ${formatBytes(item.bytes)}`}
                accessibilityState={{ checked }}
                disabled={props.busy}
                onPress={() => toggle(item.id)}
                style={styles.storageRow}
              >
                <Text>{checked ? "✓" : "○"}</Text>
                <View style={styles.grow}>
                  <Text>{item.name}</Text>
                  <Text>
                    {item.kind} · {formatBytes(item.bytes)}
                  </Text>
                </View>
              </Tappable>
            );
          })}
          {confirming ? (
            <View style={styles.stack}>
              <Text>{DATA_COPY.confirmDelete}</Text>
              <NativeButton
                accessibilityLabel="Confirm delete selected"
                mode="contained"
                disabled={props.busy}
                onPress={() => void removeSelected()}
              >
                {DATA_COPY.deleteSelected}
              </NativeButton>
              <NativeButton
                accessibilityLabel={DATA_COPY.cancel}
                disabled={props.busy}
                onPress={() => setConfirming(false)}
              >
                {DATA_COPY.cancel}
              </NativeButton>
            </View>
          ) : (
            <NativeButton
              accessibilityLabel={DATA_COPY.deleteSelected}
              disabled={props.busy || selected.size === 0}
              onPress={() => setConfirming(true)}
            >
              {DATA_COPY.deleteSelected}
            </NativeButton>
          )}
          <NativeButton
            accessibilityLabel={DATA_COPY.cleanTemporary}
            disabled={props.busy}
            onPress={() => void clean()}
          >
            {DATA_COPY.cleanTemporary}
          </NativeButton>
          <Text>{DATA_COPY.cleanTemporaryNote}</Text>
        </NativeSurface>
      ) : null}
      {show("export") ? (
        <NativeSurface
          accessibilityLabel="Export all chats"
          style={styles.card}
        >
          <Text accessibilityRole="header" variant="titleLarge">
            Export all chats
          </Text>
          <Text>{DATA_COPY.exportIntro}</Text>
          <NativeButton
            accessibilityLabel={DATA_COPY.exportAll}
            mode="contained"
            disabled={props.busy}
            onPress={props.onExport}
          >
            {DATA_COPY.exportAll}
          </NativeButton>
        </NativeSurface>
      ) : null}
      {show("import") ? (
        <NativeSurface accessibilityLabel="Import chats" style={styles.card}>
          <Text accessibilityRole="header" variant="titleLarge">
            Import chats
          </Text>
          <Text>{DATA_COPY.importIntro}</Text>
          <NativeButton
            accessibilityLabel={DATA_COPY.importChats}
            disabled={props.busy}
            onPress={props.onImport}
          >
            {DATA_COPY.importChats}
          </NativeButton>
        </NativeSurface>
      ) : null}
      {show("analytics") ? (
        <NativeSurface
          accessibilityLabel={`Analytics, ${props.chart.messageLabel}, ${props.chart.firstTokenLabel}`}
          style={styles.card}
        >
          <Text accessibilityRole="header" variant="titleLarge">
            Analytics
          </Text>
          <Text>{DATA_COPY.analyticsIntro}</Text>
          <Text variant="headlineSmall">{props.chart.messageLabel}</Text>
          <Text variant="headlineSmall">{props.chart.firstTokenLabel}</Text>
          {props.chart.bars.length === 0 ? (
            <Text>{DATA_COPY.analyticsEmpty}</Text>
          ) : (
            props.chart.bars.map((bar) => (
              <View
                key={bar.modelId}
                accessibilityLabel={`${bar.modelName}, ${bar.countLabel}, ${bar.speedLabel}`}
              >
                <Text>
                  {bar.modelName} · {bar.speedLabel} · {bar.countLabel}
                </Text>
                <View
                  style={[
                    styles.track,
                    { backgroundColor: theme.colors.surfaceDisabled },
                  ]}
                >
                  <View
                    style={{
                      width: `${Math.round(bar.bar * 100)}%`,
                      height: 8,
                      backgroundColor: theme.colors.primary,
                    }}
                  />
                </View>
              </View>
            ))
          )}
          <Text>{props.chart.savedLabel}</Text>
        </NativeSurface>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 16, padding: 16, paddingBottom: 32 },
  card: { padding: 16, gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stack: { gap: 8 },
  storageRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  grow: { flex: 1 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
});
