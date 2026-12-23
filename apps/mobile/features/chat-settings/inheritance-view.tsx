import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, TextInput, View } from "react-native";
import { Text } from "react-native-paper";
import {
  blankInheritanceDraft,
  cancelInheritanceDraft,
  customPersonaForChat,
  draftFromSaved,
  inheritanceRows,
  personaCircles,
  resetAllInheritance,
  saveInheritance,
  selectPersonaForChat,
  setInheritanceToggle,
  type InheritanceDraft,
  type InheritanceSources,
} from "./inheritance";

export interface SavedPersona {
  id: string;
  name: string;
  prompt: string;
}

function formatValue(value: unknown): string {
  if (value === true) return "On";
  if (value === false) return "Off";
  if (value === undefined || value === null || value === "") return "—";
  return String(value);
}

export function ChatInheritanceView(props: {
  savedChat: Readonly<Record<string, unknown>>;
  sources: InheritanceSources;
  personas: readonly SavedPersona[];
  libraryActiveId: string | null;
  onCommit: (chat: Record<string, unknown>, changed: boolean) => void;
  onSelectPersona?: (personaId: string) => void;
  onSavePersonaToLibrary?: (text: string) => void;
}) {
  const savedDraft = useMemo(
    () => draftFromSaved(props.savedChat),
    [props.savedChat],
  );
  const [draft, setDraft] = useState<InheritanceDraft>(savedDraft);
  const [baseline, setBaseline] = useState(savedDraft);
  const savedKey = JSON.stringify(props.savedChat);
  useEffect(() => {
    const next = draftFromSaved(props.savedChat);
    setDraft(next);
    setBaseline(next);
  }, [savedKey]);
  const rows = inheritanceRows(props.sources, draft);
  const circles = personaCircles(props.personas);
  const selected = circles.find(
    (circle) => circle.id === draft.selectedPersonaId,
  );

  const commit = (next: InheritanceDraft) => {
    const result = saveInheritance(props.savedChat, next);
    if (
      next.toggles.persona &&
      next.personaMode === "saved" &&
      next.selectedPersonaId
    ) {
      props.onSelectPersona?.(next.selectedPersonaId);
    }
    props.onCommit(result.chat, result.changed);
    const stored = draftFromSaved(result.chat);
    setDraft(stored);
    setBaseline(stored);
  };

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        Chat Settings
      </Text>
      <Text style={styles.subtitle}>
        Override global settings for this chat only.
      </Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset All"
          onPress={() => {
            const cleared = resetAllInheritance(draft);
            setDraft(cleared);
            commit(cleared);
          }}
        >
          <Text>Reset All</Text>
        </Pressable>
      </View>
      {rows.map((row) => (
        <View key={row.key} style={styles.row}>
          <View style={styles.heading}>
            <Text>{row.label}</Text>
            <Text>
              {row.source === "global" || row.source === "chat"
                ? formatValue(row.shown)
                : `${formatValue(row.shown)} · ${row.source}`}
            </Text>
          </View>
          <Switch
            accessibilityLabel={`${row.label} override`}
            value={row.on}
            onValueChange={(on) => {
              const inherited = inheritanceRows(
                props.sources,
                blankInheritanceDraft(),
              ).find((item) => item.key === row.key);
              setDraft((current) =>
                setInheritanceToggle(
                  current,
                  row.key,
                  on,
                  on
                    ? (current.values[row.key] ?? inherited?.shown)
                    : undefined,
                ),
              );
            }}
          />
          {row.on && row.key !== "persona" ? (
            <ValueField
              label={row.label}
              value={draft.values[row.key]}
              onChange={(value) =>
                setDraft((current) =>
                  setInheritanceToggle(current, row.key, true, value),
                )
              }
            />
          ) : null}
          {row.on && row.key === "persona" ? (
            <View style={styles.persona}>
              <View style={styles.actions}>
                {(["saved", "custom"] as const).map((mode) => (
                  <Pressable
                    key={mode}
                    accessibilityRole="button"
                    accessibilityLabel={mode === "saved" ? "Saved" : "Custom"}
                    accessibilityState={{
                      selected: draft.personaMode === mode,
                    }}
                    onPress={() =>
                      setDraft((current) => ({ ...current, personaMode: mode }))
                    }
                  >
                    <Text>{mode === "saved" ? "Saved" : "Custom"}</Text>
                  </Pressable>
                ))}
              </View>
              {draft.personaMode === "saved" ? (
                <View style={styles.circles}>
                  {circles.map((circle) => (
                    <Pressable
                      key={circle.id}
                      accessibilityRole="button"
                      accessibilityLabel={circle.name}
                      accessibilityState={{
                        selected: draft.selectedPersonaId === circle.id,
                      }}
                      onPress={() => {
                        const selectedPersona = selectPersonaForChat(
                          draft,
                          circle.id,
                          props.personas,
                          props.libraryActiveId,
                        );
                        setDraft(selectedPersona.draft);
                      }}
                      style={[
                        styles.circle,
                        draft.selectedPersonaId === circle.id &&
                          styles.selected,
                      ]}
                    >
                      <Text>{circle.initial}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <TextInput
                  accessibilityLabel="Custom persona"
                  value={draft.customPersona ?? ""}
                  onChangeText={(text) =>
                    setDraft((current) => customPersonaForChat(current, text))
                  }
                  style={styles.input}
                />
              )}
              {selected && draft.personaMode === "saved" ? (
                <Text>{selected.promptPreview}</Text>
              ) : null}
              {draft.personaMode === "custom" &&
              props.onSavePersonaToLibrary ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save persona to library"
                  onPress={() =>
                    props.onSavePersonaToLibrary?.(draft.customPersona ?? "")
                  }
                >
                  <Text>Save to library</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ))}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          onPress={() => setDraft(cancelInheritanceDraft(baseline))}
        >
          <Text>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save"
          onPress={() => commit(draft)}
        >
          <Text>Save</Text>
        </Pressable>
      </View>
    </View>
  );
}

function ValueField(props: {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const numeric = typeof props.value === "number" || props.label !== "Model";
  if (props.label === "Tool Calling" || props.label === "Reasoning Mode") {
    return (
      <TextInput
        accessibilityLabel={props.label}
        value={props.value === undefined ? "" : String(props.value)}
        onChangeText={(text) => {
          if (props.label === "Tool Calling") {
            props.onChange(
              text.trim().toLowerCase() !== "off" && text.trim() !== "false",
            );
            return;
          }
          props.onChange(text);
        }}
        style={styles.input}
      />
    );
  }
  return (
    <TextInput
      accessibilityLabel={props.label}
      keyboardType={
        numeric && props.label !== "Model" ? "decimal-pad" : "default"
      }
      value={props.value === undefined ? "" : String(props.value)}
      onChangeText={(text) => {
        if (props.label === "Model") {
          props.onChange(text);
          return;
        }
        const value = Number(text);
        props.onChange(Number.isFinite(value) ? value : text);
      }}
      style={styles.input}
    />
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  title: { fontSize: 22, fontWeight: "700" },
  subtitle: { fontSize: 14 },
  row: { gap: 6, paddingVertical: 8 },
  heading: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  actions: { flexDirection: "row", gap: 12 },
  persona: { gap: 8 },
  circles: { flexDirection: "row", gap: 8 },
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  selected: { borderWidth: 2 },
  input: { borderWidth: 1, borderRadius: 8, padding: 8, minHeight: 44 },
});
