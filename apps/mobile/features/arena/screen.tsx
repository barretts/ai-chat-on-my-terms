import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "react-native-paper";
import { NativeButton, Tappable } from "@locallab/ui-native-primitives";
import { describeError } from "../diagnostics/errors";
import {
  ADD_MODEL_LABEL,
  ADD_STEP,
  ARENA_INFO_STEPS,
  FULL_SUITE,
  GOT_IT,
  HOW_ARENA_WORKS,
  NO_RACES,
  PROMPT_CHIPS,
  PROMPT_FIELD,
  QUICK_LABEL,
  SPEED_RACE,
  SUGGEST_LABEL,
  WHO_MIX,
  WHO_RACING,
  YOUR_PROMPT,
  assignLane,
  canStart,
  closeAdder,
  emptyBoard,
  fillPrompt,
  openAdder,
  promptFor,
  runnableModels,
  selectMode,
  setInfo,
  startButtonLabel,
  suggestPhoneDesktop,
  type ArenaBoard,
  type ArenaPlace,
  type LaneLetter,
  type LaneModel,
} from "./board";
import { historyLines, type ArenaHistoryEntry } from "./race";
import { publishArenaShares, type ArenaSpeedShare } from "./share";
import { useAnnouncedState, notifyTodo } from "../feedback/notice";

export function ArenaScreen(props: {
  places: readonly ArenaPlace[];
  fitLine: string;
  history: readonly ArenaHistoryEntry[];
  shareResults: boolean;
  deviceClass: string;
  onClose: () => void;
  onRun: (input: {
    prompt: string;
    lanes: readonly LaneModel[];
  }) => Promise<ArenaHistoryEntry>;
  onShare: (payload: ArenaSpeedShare) => void | Promise<void>;
}) {
  const [board, setBoard] = useState<ArenaBoard>(emptyBoard);
  const [picked, setPicked] = useState<ArenaPlace | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [past, setPast] = useState<readonly ArenaHistoryEntry[]>(props.history);
  const [latest, setLatest] = useState<ArenaHistoryEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useAnnouncedState("", "error");
  const ready = canStart(board);

  useEffect(() => {
    setPast(props.history);
  }, [props.history]);

  const beginAdd = (letter: LaneLetter) => {
    setPicked(null);
    setBoard((current) => openAdder(current, letter));
  };

  const chooseModel = (
    place: ArenaPlace,
    model: ArenaPlace["models"][number],
  ) => {
    const letter = board.addingLetter;
    if (!letter) return;
    const lane: LaneModel = {
      connectionId: model.connectionId,
      modelId: model.modelId,
      label: model.label,
      placeTitle: place.title,
      side: place.side,
      runnable: true,
    };
    setPicked(null);
    setBoard((current) => assignLane(current, letter, lane));
  };

  const start = async () => {
    if (!canStart(board) || busy) return;
    setBusy(true);
    setError("");
    try {
      const entry = await props.onRun({
        prompt: promptFor(board),
        lanes: runnableModels(board),
      });
      await publishArenaShares(
        props.shareResults,
        {
          deviceClass: props.deviceClass,
          results: entry.results.map((result) => ({
            model: result.label,
            speed: result.tokensPerSecond,
          })),
          prompt: entry.prompt,
          answers: entry.results.map((result) => result.answer),
        },
        props.onShare,
      );
      setLatest(entry);
      setPast((current) => [
        entry,
        ...current.filter((item) => item.id !== entry.id),
      ]);
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Start the arena",
          recovery:
            "Check that both models are still available, then start again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
    >
      <View style={styles.header}>
        <Tappable accessibilityRole="button" onPress={props.onClose}>
          <Text>Back</Text>
        </Tappable>
        <Text accessibilityRole="header" variant="titleLarge">
          Arena
        </Text>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Arena history"
          onPress={() => setHistoryOpen((open) => !open)}
        >
          <Text>History</Text>
        </Tappable>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={HOW_ARENA_WORKS}
          onPress={() => setBoard((current) => setInfo(current, true))}
        >
          <Text>Info</Text>
        </Tappable>
      </View>

      {error ? <Text accessibilityRole="alert">{error}</Text> : null}

      <Text accessibilityRole="header" variant="titleMedium">
        {WHO_RACING}
      </Text>
      <Text>{WHO_MIX}</Text>

      {board.lanes.map((lane) => (
        <Tappable
          key={lane.letter}
          accessibilityRole="button"
          accessibilityLabel={
            lane.model
              ? `${lane.letter} ${lane.model.placeTitle} ${lane.model.label}`
              : `${lane.letter} ${ADD_MODEL_LABEL}`
          }
          onPress={() => beginAdd(lane.letter)}
          style={styles.card}
        >
          <Text variant="titleMedium">{lane.letter}</Text>
          <Text>
            {lane.model
              ? `${lane.model.placeTitle} · ${lane.model.label}`
              : ADD_MODEL_LABEL}
          </Text>
        </Tappable>
      ))}

      <Tappable
        accessibilityRole="button"
        accessibilityLabel={SUGGEST_LABEL}
        onPress={() =>
          setBoard((current) => suggestPhoneDesktop(current, props.places))
        }
      >
        <Text>{SUGGEST_LABEL}</Text>
      </Tappable>
      {board.notice ? (
        <Text accessibilityLiveRegion="polite">{board.notice}</Text>
      ) : null}

      <View style={styles.row}>
        {(
          [
            ["speed", SPEED_RACE],
            ["prompt", YOUR_PROMPT],
          ] as const
        ).map(([mode, label]) => (
          <Tappable
            key={mode}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ selected: board.mode === mode }}
            onPress={() => setBoard((current) => selectMode(current, mode))}
            style={styles.card}
          >
            <Text>{label}</Text>
          </Tappable>
        ))}
      </View>
      <View style={styles.row}>
        <Tappable
          accessibilityRole="radio"
          accessibilityLabel={QUICK_LABEL}
          accessibilityState={{ selected: board.length === "quick" }}
          onPress={() =>
            setBoard((current) => ({ ...current, length: "quick" }))
          }
          style={styles.card}
        >
          <Text>{QUICK_LABEL}</Text>
        </Tappable>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={FULL_SUITE.label}
          onPress={() =>
            notifyTodo(
              "Full suite cannot be chosen yet. Needed: define its prompts and how long it runs, then make this option selectable.",
            )
          }
          style={styles.card}
        >
          <Text>{FULL_SUITE.label}</Text>
        </Tappable>
      </View>

      {board.mode === "prompt" ? (
        <View style={styles.card}>
          <TextInput
            accessibilityLabel={PROMPT_FIELD}
            label={PROMPT_FIELD}
            mode="outlined"
            multiline
            value={board.prompt}
            onChangeText={(prompt) =>
              setBoard((current) => ({ ...current, prompt }))
            }
          />
          {PROMPT_CHIPS.map((sentence) => (
            <Tappable
              key={sentence}
              accessibilityRole="button"
              accessibilityLabel={sentence}
              onPress={() =>
                setBoard((current) => fillPrompt(current, sentence))
              }
            >
              <Text>{sentence}</Text>
            </Tappable>
          ))}
        </View>
      ) : null}

      <Text accessibilityLabel={props.fitLine}>{props.fitLine}</Text>

      <NativeButton
        mode="contained"
        accessibilityLabel={startButtonLabel(board.mode)}
        accessibilityState={{ disabled: !ready || busy }}
        disabled={!ready || busy}
        onPress={() => void start()}
        testID="arena-start"
      >
        {busy ? "Racing…" : startButtonLabel(board.mode)}
      </NativeButton>

      {latest
        ? historyLines(latest).map((line, index) => (
            <Text key={`${latest.id}-${index}`}>{line}</Text>
          ))
        : null}

      {board.infoOpen ? (
        <View accessibilityRole="summary" style={styles.card}>
          <Text accessibilityRole="header" variant="titleMedium">
            {HOW_ARENA_WORKS}
          </Text>
          {ARENA_INFO_STEPS.map((step, index) => (
            <Text key={step}>{`${index + 1}. ${step}`}</Text>
          ))}
          <Tappable
            accessibilityRole="button"
            accessibilityLabel={GOT_IT}
            onPress={() => setBoard((current) => setInfo(current, false))}
          >
            <Text>{GOT_IT}</Text>
          </Tappable>
        </View>
      ) : null}

      {historyOpen ? (
        <View style={styles.card}>
          <Text accessibilityRole="header" variant="titleMedium">
            Arena history
          </Text>
          {past.length ? (
            past.map((entry) => (
              <View key={entry.id}>
                {historyLines(entry).map((line, index) => (
                  <Text key={`${entry.id}-${index}`}>{line}</Text>
                ))}
              </View>
            ))
          ) : (
            <Text>{NO_RACES}</Text>
          )}
        </View>
      ) : null}

      {board.addingLetter ? (
        <View accessibilityLabel="Add model" style={styles.card}>
          <Text accessibilityRole="header">{ADD_STEP}</Text>
          {picked ? (
            <>
              <Tappable
                accessibilityRole="button"
                accessibilityLabel="Back to where it runs"
                onPress={() => setPicked(null)}
              >
                <Text>Back</Text>
              </Tappable>
              {picked.models.map((model) => (
                <Tappable
                  key={`${picked.id}:${model.modelId}`}
                  accessibilityRole="button"
                  accessibilityLabel={model.label}
                  onPress={() => chooseModel(picked, model)}
                >
                  <Text>{model.label}</Text>
                </Tappable>
              ))}
            </>
          ) : (
            props.places.map((place) => (
              <Tappable
                key={place.id}
                accessibilityRole="button"
                accessibilityLabel={place.title}
                accessibilityState={{ disabled: !place.enabled }}
                disabled={!place.enabled}
                onPress={() => setPicked(place)}
              >
                <Text>{place.title}</Text>
                {place.detail ? <Text>{place.detail}</Text> : null}
              </Tappable>
            ))
          )}
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Close add model"
            onPress={() => {
              setPicked(null);
              setBoard((current) => closeAdder(current));
            }}
          >
            <Text>Close</Text>
          </Tappable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  row: { flexDirection: "row", gap: 12 },
  card: { gap: 8, paddingVertical: 8, paddingHorizontal: 12, minHeight: 44 },
});
