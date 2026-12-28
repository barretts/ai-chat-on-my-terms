import { useEffect, useMemo, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import {
  VisibleButton as Button,
  Tappable,
  VisibleSwitch as Switch,
} from "@locallab/ui/primitives";
import { chosenAccentColor, contrastText } from "../personas/card-colors";
import {
  blankInheritanceDraft,
  cancelInheritanceDraft,
  customPersonaForChat,
  draftFromSaved,
  inheritanceRows,
  personaOptions,
  personaRowSummary,
  resetAllInheritance,
  saveInheritance,
  selectPersonaForChat,
  setInheritanceToggle,
  type InheritanceDraft,
  type InheritanceSources,
  type PersonaOption,
} from "./inheritance";

export interface SavedPersona {
  id: string;
  name: string;
  prompt: string;
  description?: string;
  accentColor?: string;
}

const PERSONA_MODES = [
  { id: "saved", label: "Pick a persona" },
  { id: "custom", label: "Write my own" },
] as const;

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
  /** The persona this chat already uses, when one was chosen elsewhere. */
  activePersonaId?: string;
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
  const options = useMemo(
    () => personaOptions(props.personas),
    [props.personas],
  );
  const selected = options.find(
    (option) => option.id === draft.selectedPersonaId,
  );
  const activePersonaName = options.find(
    (option) => option.id === props.activePersonaId,
  )?.name;
  // The full list is long, so once a persona is chosen it folds down to that
  // one row until the person asks to change it.
  const [choosing, setChoosing] = useState(false);
  const unsavedChoice =
    !!selected &&
    (!baseline.toggles.persona ||
      baseline.personaMode !== "saved" ||
      baseline.selectedPersonaId !== selected.id);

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
                {row.key === "persona"
                  ? personaRowSummary(draft, options, activePersonaName)
                  : row.source === "global" || row.source === "chat"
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
                {PERSONA_MODES.map((mode) => (
                  <Button
                    key={mode.id}
                    compact
                    mode={
                      draft.personaMode === mode.id
                        ? "contained-tonal"
                        : "outlined"
                    }
                    accessibilityLabel={mode.label}
                    accessibilityState={{
                      selected: draft.personaMode === mode.id,
                    }}
                    contentStyle={styles.buttonContent}
                    onPress={() =>
                      setDraft((current) => ({
                        ...current,
                        personaMode: mode.id,
                      }))
                    }
                  >
                    {mode.label}
                  </Button>
                ))}
              </View>
              {draft.personaMode === "custom" ? (
                <>
                  <Text style={quiet}>
                    Describe how the assistant should speak and behave in this
                    chat.
                  </Text>
                  <TextInput
                    accessibilityLabel="Custom persona"
                    placeholder="For example: a patient tutor who explains with short examples"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    multiline
                    value={draft.customPersona ?? ""}
                    onChangeText={(text) =>
                      setDraft((current) => customPersonaForChat(current, text))
                    }
                    style={[styles.input, styles.customInput, field]}
                  />
                </>
              ) : options.length === 0 ? (
                <Text style={quiet}>
                  You have no saved personas yet. Add one on the Personas page,
                  or choose Write my own.
                </Text>
              ) : selected && !choosing ? (
                <>
                  <PersonaOptionRow
                    option={selected}
                    selected
                    accessibilityRole="button"
                    accessibilityLabel={`${selected.name}, selected. Change persona`}
                    trailing="Change"
                    onPress={() => setChoosing(true)}
                  />
                  {unsavedChoice ? (
                    <Text style={quiet}>
                      Press Save below to use {selected.name} in this chat.
                    </Text>
                  ) : null}
                </>
              ) : (
                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Persona for this chat"
                  style={styles.options}
                >
                  {options.map((option) => (
                    <PersonaOptionRow
                      key={option.id}
                      option={option}
                      selected={draft.selectedPersonaId === option.id}
                      accessibilityRole="radio"
                      accessibilityLabel={`${option.name}. ${option.summary}`}
                      onPress={() => {
                        setDraft(
                          selectPersonaForChat(
                            draft,
                            option.id,
                            props.personas,
                            props.libraryActiveId,
                          ).draft,
                        );
                        setChoosing(false);
                      }}
                    />
                  ))}
                </View>
              )}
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

/** A persona as a readable row: coloured initial, name, one line about it. */
function PersonaOptionRow(props: {
  option: PersonaOption;
  selected: boolean;
  accessibilityRole: "radio" | "button";
  accessibilityLabel: string;
  /** Text shown at the right edge instead of the radio mark. */
  trailing?: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { option, selected } = props;
  const chosenAccent = chosenAccentColor(option.accentColor ?? "");
  const avatarColor = chosenAccent ?? theme.colors.primary;
  const avatarText = chosenAccent
    ? contrastText(chosenAccent)
    : theme.colors.onPrimary;
  const ink = selected
    ? theme.colors.onPrimaryContainer
    : theme.colors.onSurface;
  const quietInk = selected
    ? theme.colors.onPrimaryContainer
    : theme.colors.onSurfaceVariant;
  return (
    <Tappable
      accessibilityRole={props.accessibilityRole}
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={
        props.accessibilityRole === "radio"
          ? { checked: selected }
          : { selected }
      }
      onPress={props.onPress}
      style={[
        styles.option,
        { borderColor: theme.colors.outlineVariant },
        selected && {
          borderColor: theme.colors.primary,
          backgroundColor: theme.colors.primaryContainer,
        },
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
        <Text style={[styles.avatarText, { color: avatarText }]}>
          {option.initial}
        </Text>
      </View>
      <View style={styles.optionText}>
        <Text variant="titleMedium" numberOfLines={1} style={{ color: ink }}>
          {option.name}
        </Text>
        <Text
          variant="bodyMedium"
          numberOfLines={2}
          style={{ color: quietInk }}
        >
          {option.summary}
        </Text>
      </View>
      {props.trailing ? (
        <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
          {props.trailing}
        </Text>
      ) : (
        <View
          style={[
            styles.radio,
            {
              borderColor: selected
                ? theme.colors.primary
                : theme.colors.outline,
            },
          ]}
        >
          {selected ? (
            <View
              style={[
                styles.radioDot,
                { backgroundColor: theme.colors.primary },
              ]}
            />
          ) : null}
        </View>
      )}
    </Tappable>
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
  options: { gap: 8 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  optionText: { flex: 1, gap: 2 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 18, fontWeight: "700" },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  customInput: { minHeight: 88, textAlignVertical: "top" },
  input: { borderWidth: 1, borderRadius: 8, padding: 8, minHeight: 44 },
});
