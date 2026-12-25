import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import {
  NativeSurface,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";
import type { WatchSettings } from "./settings";

/** Two switches. They apply the next time the phone reaches the watch. */
export function WatchSettingsScreen(props: {
  settings: WatchSettings;
  busy: boolean;
  onChange: (next: WatchSettings) => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text accessibilityRole="header" variant="titleLarge">
        Apple Watch
      </Text>
      <Text>These apply on the watch as soon as the iPhone can reach it.</Text>
      <NativeSurface accessibilityLabel="Show personas" style={styles.card}>
        <View style={styles.row}>
          <View style={styles.grow}>
            <Text>Show personas</Text>
            <Text>
              The persona row on the watch home screen. Off removes that row
              completely.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Show personas"
            value={props.settings.showPersonas}
            disabled={props.busy}
            onValueChange={(showPersonas) =>
              props.onChange({ ...props.settings, showPersonas })
            }
          />
        </View>
      </NativeSurface>
      <NativeSurface accessibilityLabel="Assistant bubbles" style={styles.card}>
        <View style={styles.row}>
          <View style={styles.grow}>
            <Text>Assistant bubbles</Text>
            <Text>
              Assistant replies sit in a bubble. Off lets them run the full
              width of the watch.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Assistant bubbles"
            value={props.settings.assistantBubbles}
            disabled={props.busy}
            onValueChange={(assistantBubbles) =>
              props.onChange({ ...props.settings, assistantBubbles })
            }
          />
        </View>
      </NativeSurface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 16, padding: 16, paddingBottom: 32 },
  card: { padding: 16 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  grow: { flex: 1, gap: 4 },
});
