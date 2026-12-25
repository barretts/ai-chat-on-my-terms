import { useState, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import {
  NativeButton,
  NativeSurface,
  Tappable,
} from "@locallab/ui-native-primitives";
import { whisperTranscription } from "../../platform/whisper";
import {
  ACCURACY_GUIDE,
  ACCURACY_HELP,
  ACCURACY_HELP_TITLE,
  ACCURACY_ROWS,
  playableTranscript,
  selectAccuracyRung,
  selectedAccuracyRow,
  TRANSCRIPTION_INTRO,
  transcriptLibrary,
  type TranscriptFile,
} from "./ladder";
import { notifyUnwired } from "../feedback/notice";

export function TranscriptionLadder(props: {
  transcripts?: readonly TranscriptFile[];
  playingId?: string | null;
  onPlay?: (item: TranscriptFile) => void;
  onStop?: () => void;
}) {
  const theme = useTheme();
  const whisper = useSyncExternalStore(
    whisperTranscription.subscribe,
    whisperTranscription.snapshot,
    whisperTranscription.snapshot,
  );
  const [help, setHelp] = useState(false);
  const [selectedId, setSelectedId] = useState(selectedAccuracyRow().id);
  const selected =
    ACCURACY_ROWS.find((row) => row.id === selectedId) ?? ACCURACY_ROWS[0]!;
  const ready =
    selected.whisperId !== null &&
    whisper.installedModelIds.includes(selected.whisperId);
  const library = transcriptLibrary(props.transcripts ?? []);
  return (
    <View style={styles.stack}>
      <Text variant="bodyMedium">{TRANSCRIPTION_INTRO}</Text>
      <NativeSurface
        accessibilityLabel="Ready to transcribe"
        style={styles.card}
      >
        <Text variant="titleMedium">
          {ready ? "Ready to transcribe" : "Download a model to transcribe"}
        </Text>
        <Text variant="bodySmall">
          {selected.name} · {selected.size}
        </Text>
      </NativeSurface>
      <View style={styles.heading}>
        <Text accessibilityRole="header" variant="titleMedium">
          Accuracy
        </Text>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={ACCURACY_HELP_TITLE}
          onPress={() => setHelp(true)}
          testID="accuracy-help"
        >
          <Text>Help</Text>
        </Tappable>
      </View>
      <Text variant="bodySmall">{ACCURACY_GUIDE}</Text>
      {help ? (
        <NativeSurface
          accessibilityLabel={ACCURACY_HELP_TITLE}
          style={styles.card}
        >
          <Text variant="titleSmall">{ACCURACY_HELP_TITLE}</Text>
          <Text testID="accuracy-help-body">{ACCURACY_HELP}</Text>
          <NativeButton
            accessibilityLabel="Dismiss accuracy help"
            onPress={() => setHelp(false)}
          >
            Dismiss
          </NativeButton>
        </NativeSurface>
      ) : null}
      {ACCURACY_ROWS.map((row) => {
        const installed =
          row.whisperId !== null &&
          whisper.installedModelIds.includes(row.whisperId);
        return (
          <Tappable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={row.name}
            accessibilityState={{ selected: row.id === selected.id }}
            testID={`accuracy-${row.id}`}
            onPress={() => {
              const next = selectAccuracyRung(row.id);
              setSelectedId(next.id);
              if (
                next.whisperId &&
                whisper.installedModelIds.includes(next.whisperId)
              )
                void whisperTranscription.setModel(next.whisperId);
            }}
            style={styles.row}
          >
            <Text variant="titleSmall">
              {row.name}
              {row.id === selected.id ? " · Selected" : ""}
            </Text>
            <Text variant="bodySmall">
              {row.detail} · {row.size}
              {installed ? " · Downloaded" : row.whisperId ? " · Download" : ""}
            </Text>
          </Tappable>
        );
      })}
      <Text accessibilityRole="header" variant="titleMedium">
        Your transcripts
      </Text>
      {library.empty ? (
        <Text testID="transcript-library-empty">{library.empty}</Text>
      ) : null}
      {library.rows.map((item) => (
        <View key={item.id} style={styles.row}>
          <Text variant="titleSmall">{item.name}</Text>
          <Text variant="bodySmall" numberOfLines={2}>
            {item.text || "The audio is still playable."}
          </Text>
          <NativeButton
            accessibilityLabel={
              props.playingId === item.id
                ? `Stop playing ${item.name}`
                : `Play ${item.name}`
            }
            testID={`transcript-play-${item.id}`}
            onPress={() => {
              if (props.playingId === item.id) {
                {
                  if (props.onStop) props.onStop();
                  else notifyUnwired("Stop sample");
                }
                return;
              }
              const play = playableTranscript(item);
              {
                if (props.onPlay)
                  props.onPlay({ ...item, audioUri: play.audioUri });
                else notifyUnwired("Play sample");
              }
            }}
          >
            {props.playingId === item.id ? "Stop" : "Play"}
          </NativeButton>
        </View>
      ))}
      <Text
        variant="bodySmall"
        style={{ color: theme.colors.onSurfaceVariant }}
      >
        {selected.whisperId
          ? "The attach sheet transcribes with the selected accuracy."
          : "This accuracy is listed here. This device does not have that download yet."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  card: { gap: 8, padding: 16 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  row: { gap: 4, paddingVertical: 8 },
});
