import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import {
  BUILD_IN_SHORTCUTS,
  BUILD_YOUR_OWN,
  SEARCH_BY_VOICE,
  SHORTCUT_INTRO,
  SHORTCUT_SAMPLES,
  SHORTCUTS_APP_LABEL,
  SHORTCUTS_APP_URL,
  SHORTCUTS_DOCUMENTATION_LABEL,
  SHORTCUTS_DOCUMENTATION_URL,
  VOICE_COMMANDS,
} from "./catalog";
import { Tappable } from "@locallab/ui-native-primitives";

export function ShortcutsScreen(props: {
  notice: string;
  onCopy: (url: string) => Promise<void>;
  onOpen: (url: string) => void;
  onClose: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Tappable accessibilityRole="button" onPress={props.onClose}>
        <Text>Back</Text>
      </Tappable>
      <Text accessibilityRole="header" variant="headlineSmall">
        Siri & Shortcuts
      </Text>
      <Text>{SHORTCUT_INTRO}</Text>
      {props.notice ? (
        <Text accessibilityLiveRegion="polite">{props.notice}</Text>
      ) : null}
      <Text accessibilityRole="header" variant="titleMedium">
        Voice commands
      </Text>
      <Text>{VOICE_COMMANDS}</Text>
      <Text accessibilityRole="header" variant="titleMedium">
        Search the web by voice
      </Text>
      <Text>{SEARCH_BY_VOICE}</Text>
      <Text accessibilityRole="header" variant="titleMedium">
        Sample Shortcuts
      </Text>
      {SHORTCUT_SAMPLES.map((sample) => (
        <View key={sample.action} style={styles.card}>
          <Text variant="titleSmall">{sample.title}</Text>
          <Text>{sample.detail}</Text>
        </View>
      ))}
      <Text accessibilityRole="header" variant="titleMedium">
        Build your own
      </Text>
      {BUILD_YOUR_OWN.map((action) => (
        <Text key={action}>{action}</Text>
      ))}
      <Text accessibilityRole="header" variant="titleMedium">
        URL scheme
      </Text>
      <Text>{BUILD_IN_SHORTCUTS}</Text>
      {SHORTCUT_SAMPLES.map((sample) => (
        <View key={`${sample.action}-url`} style={styles.card}>
          <Text>{sample.path}</Text>
          <Text selectable>{sample.url}</Text>
          <Text>{sample.blurb}</Text>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel={`Copy ${sample.title}`}
            onPress={() => void props.onCopy(sample.url)}
          >
            <Text>Copy</Text>
          </Tappable>
        </View>
      ))}
      <Tappable
        accessibilityRole="link"
        accessibilityLabel={SHORTCUTS_DOCUMENTATION_LABEL}
        onPress={() => props.onOpen(SHORTCUTS_DOCUMENTATION_URL)}
      >
        <Text>{SHORTCUTS_DOCUMENTATION_LABEL}</Text>
      </Tappable>
      <Tappable
        accessibilityRole="link"
        accessibilityLabel={SHORTCUTS_APP_LABEL}
        onPress={() => props.onOpen(SHORTCUTS_APP_URL)}
      >
        <Text>{SHORTCUTS_APP_LABEL}</Text>
      </Tappable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12 },
  card: { gap: 6 },
});
