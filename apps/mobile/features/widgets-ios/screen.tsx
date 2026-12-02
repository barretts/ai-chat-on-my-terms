import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "react-native-paper";
import { NativeButton, NativeSurface } from "@locallab/ui-native-primitives";
import {
  latestWidgetValue,
  type WidgetKind,
  type WidgetPageCopy,
  type WidgetSlots,
} from "./prompts";

/** Two prompts, one shape. The page shows the latest answer, not the prompt. */
export function WidgetSettingsScreen(props: {
  slots: WidgetSlots;
  copy: WidgetPageCopy;
  busy: boolean;
  status: string;
  error: string;
  onSave: (kind: WidgetKind, prompt: string) => void;
  onRefreshNews: () => void;
}) {
  const [background, setBackground] = useState(props.slots.background.prompt);
  const [news, setNews] = useState(props.slots.news.prompt);
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
    >
      {props.error ? (
        <Text accessibilityRole="alert">{props.error}</Text>
      ) : null}
      {props.status ? (
        <Text accessibilityLiveRegion="polite">{props.status}</Text>
      ) : null}
      <Text accessibilityRole="header" variant="titleLarge">
        Widget Settings
      </Text>
      <Text>{props.copy.intro}</Text>
      <NativeSurface accessibilityLabel="Background prompt" style={styles.card}>
        <Text accessibilityRole="header" variant="titleMedium">
          Background prompt
        </Text>
        <Text>{props.copy.backgroundHelp}</Text>
        <TextInput
          accessibilityLabel="Background Prompt"
          label="Background Prompt"
          mode="outlined"
          multiline
          value={background}
          editable={!props.busy}
          onChangeText={setBackground}
        />
        <NativeButton
          accessibilityLabel="Save background prompt"
          mode="contained"
          disabled={props.busy}
          onPress={() => props.onSave("background", background)}
        >
          Save
        </NativeButton>
        <Text>
          {props.copy.latestLabel}: {latestWidgetValue(props.slots.background)}
        </Text>
      </NativeSurface>
      <NativeSurface accessibilityLabel="News briefing" style={styles.card}>
        <Text accessibilityRole="header" variant="titleMedium">
          {props.copy.newsTitle}
        </Text>
        <Text>{props.copy.newsHelp}</Text>
        <TextInput
          accessibilityLabel="News topic prompt"
          label="News topic prompt"
          mode="outlined"
          multiline
          value={news}
          editable={!props.busy}
          onChangeText={setNews}
        />
        <View style={styles.row}>
          <NativeButton
            accessibilityLabel="Save news topic prompt"
            mode="contained"
            disabled={props.busy}
            onPress={() => props.onSave("news", news)}
          >
            Save
          </NativeButton>
          <NativeButton
            accessibilityLabel="Refresh news widget"
            disabled={props.busy}
            onPress={props.onRefreshNews}
          >
            Refresh
          </NativeButton>
        </View>
        <Text>
          {props.copy.latestLabel}: {latestWidgetValue(props.slots.news)}
        </Text>
      </NativeSurface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 16, padding: 16, paddingBottom: 32 },
  card: { padding: 16, gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
