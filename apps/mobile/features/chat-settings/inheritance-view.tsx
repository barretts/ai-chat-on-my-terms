import { useEffect, useMemo, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import {
  VisibleButton as Button,
  Tappable,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";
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
  if (value === undefined || value === null || value === "") return "Not set";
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

  const theme = useTheme();
  const quiet = { color: theme.colors.onSurfaceVariant };
  const field = {
    borderColor: theme.colors.outline,
    color: theme.colors.onSurface,
    backgroundColor: theme.colors.surface,
  };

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
      <Text style={[styles.subtitle, quiet]}>
        Override global settings for this chat only. Turn a row on to set its
        value here.
      </Text>
      <View style={styles.actions}>
        <Button
          mode="outlined"
          compact
          accessibilityLabel="Reset All"
          contentStyle={styles.buttonContent}
          onPress={() => {
            const cleared = resetAllInheritance(draft);
            setDraft(cleared);
            commit(cleared);
          }}
        >
          Reset All
        </Button>
      </View>
      {rows.map((row) => (
        <View
          key={row.key}
          style={[styles.row, { borderTopColor: theme.colors.outlineVariant }]}
        >
          <View style={styles.rowLine}>
            <View style={styles.heading}>
              <Text variant="titleMedium">{row.label}</Text>
              <Text style={quiet}>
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
          </View>
          {row.on && row.key !== "persona" ? (
            <ValueField
              style={field}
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
                  <Button
                    key={mode}
                    compact
                    mode={
                      draft.personaMode === mode
                        ? "contained-tonal"
                        : "outlined"
                    }
                    accessibilityLabel={mode === "saved" ? "Saved" : "Custom"}
                    accessibilityState={{
                      selected: draft.personaMode === mode,
                    }}
                    contentStyle={styles.buttonContent}
                    onPress={() =>
                      setDraft((current) => ({ ...current, personaMode: mode }))
                    }
                  >
                    {mode === "saved" ? "Saved" : "Custom"}
                  </Button>
                ))}
              </View>
              {draft.personaMode === "saved" ? (
                <View style={styles.circles}>
                  {circles.map((circle) => (
                    <Tappable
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
                        { borderColor: theme.colors.outline },
                        draft.selectedPersonaId === circle.id && {
                          borderWidth: 2,
                          borderColor: theme.colors.primary,
                          backgroundColor: theme.colors.primaryContainer,
                        },
                      ]}
                    >
                      <Text>{circle.initial}</Text>
                    </Tappable>
                  ))}
                </View>
              ) : (
                <TextInput
                  accessibilityLabel="Custom persona"
                  value={draft.customPersona ?? ""}
                  onChangeText={(text) =>
                    setDraft((current) => customPersonaForChat(current, text))
                  }
                  style={[styles.input, field]}
                />
              )}
              {selected && draft.personaMode === "saved" ? (
                <Text style={quiet}>{selected.promptPreview}</Text>
              ) : null}
              {draft.personaMode === "custom" &&
              props.onSavePersonaToLibrary ? (
                <Button
                  mode="outlined"
                  compact
                  accessibilityLabel="Save persona to library"
                  contentStyle={styles.buttonContent}
                  style={styles.start}
                  onPress={() =>
                    props.onSavePersonaToLibrary?.(draft.customPersona ?? "")
                  }
                >
                  Save to library
                </Button>
              ) : null}
            </View>
          ) : null}
        </View>
      ))}
      <View
        style={[
          styles.actions,
          styles.footer,
          { borderTopColor: theme.colors.outlineVariant },
        ]}
      >
        <Button
          mode="outlined"
          accessibilityLabel="Cancel"
          contentStyle={styles.buttonContent}
          onPress={() => setDraft(cancelInheritanceDraft(baseline))}
        >
          Cancel
        </Button>
        <Button
          mode="contained"
          accessibilityLabel="Save"
          contentStyle={styles.buttonContent}
          style={styles.grow}
          onPress={() => commit(draft)}
        >
          Save
        </Button>
      </View>
    </View>
  );
}

function ValueField(props: {
  style: { borderColor: string; color: string; backgroundColor: string };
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
        style={[styles.input, props.style]}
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
      style={[styles.input, props.style]}
    />
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  title: { fontSize: 22, fontWeight: "700" },
  subtitle: { fontSize: 14 },
  row: {
    gap: 8,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  // Label and current value on the left, the override switch on the right.
  rowLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
  },
  heading: { flex: 1, gap: 2 },
  actions: { flexDirection: "row", gap: 12, alignItems: "center" },
  footer: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  buttonContent: { minHeight: 44 },
  grow: { flex: 1 },
  start: { alignSelf: "flex-start" },
  persona: { gap: 8 },
  circles: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  input: { borderWidth: 1, borderRadius: 8, padding: 8, minHeight: 44 },
});
