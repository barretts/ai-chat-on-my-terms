import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text, TextInput, useTheme } from "react-native-paper";
import {
  NativeButton,
  VisibleSwitch as Switch,
  containerEdgeColor,
} from "@locallab/ui-native-primitives";
import { PERSONA_GENERATOR_LIMITS } from "@locallab/personas-generator";
import {
  CRAFTING_STATUS,
  GENERATOR_COPY,
  GENERATOR_PLACEHOLDER,
  editGeneratedDescription,
  generationDraft,
  generationRequest,
  surpriseDescription,
  type PersonaGenerateHandler,
  type PersonaGenerationDraft,
} from "./index";

/**
 * Generator modal. The reply is a draft in the editor. Nothing is saved, and
 * the draft does not become the active prompt, until the person saves it.
 */
export function PersonaGeneratorForm(props: {
  generate: PersonaGenerateHandler;
  modelName: string;
  onApply: (draft: PersonaGenerationDraft) => void;
  onCancel: () => void;
  /** Disables the form while the surrounding editor is busy. */
  editorBusy?: boolean;
}) {
  const theme = useTheme();
  const [idea, setIdea] = useState("");
  const [thinking, setThinking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const controller = useRef<AbortController | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
      controller.current = null;
    };
  }, []);

  const generate = () => {
    if (busy || props.editorBusy === true) return;
    const active = new AbortController();
    controller.current = active;
    const request = generationRequest(idea, thinking);
    setBusy(true);
    setNote(CRAFTING_STATUS);
    void props
      .generate(request.idea, active.signal, { thinking: request.thinking })
      .then((result) => {
        if (!alive.current) return;
        if (result.status === "generated") {
          props.onApply(generationDraft(result.persona));
          setNote("");
        } else if (result.status === "canceled") {
          setNote("");
        } else {
          setNote(result.message);
        }
      })
      .catch(() => {
        if (!alive.current) return;
        setNote(
          "Generation failed before it reached the model. Choose a model in Connections and try again.",
        );
      })
      .finally(() => {
        if (controller.current === active) controller.current = null;
        if (alive.current) setBusy(false);
      });
  };

  const cancel = () => {
    controller.current?.abort();
    props.onCancel();
  };

  const modelLabel = props.modelName.trim() || "Loaded model";

  return (
    <View
      accessibilityLabel="AI Persona Generator"
      style={[styles.card, { borderColor: containerEdgeColor(theme.colors) }]}
    >
      <Text variant="titleMedium">Persona Generator</Text>
      <Text
        variant="bodySmall"
        style={{ color: theme.colors.onSurfaceVariant }}
      >
        {GENERATOR_COPY}
      </Text>
      <TextInput
        label="Description"
        accessibilityLabel="Describe who you want to chat with"
        value={idea}
        placeholder={GENERATOR_PLACEHOLDER}
        multiline
        maxLength={PERSONA_GENERATOR_LIMITS.ideaCharacters}
        onChangeText={(text) => setIdea(editGeneratedDescription(idea, text))}
        disabled={busy}
      />
      <View
        accessibilityLabel={`Model ${modelLabel}`}
        style={[styles.model, { borderColor: theme.colors.outline }]}
      >
        <Text>{modelLabel}</Text>
      </View>
      <View style={styles.actions}>
        <Text style={styles.flex}>Thinking</Text>
        <Switch
          accessibilityLabel="Thinking"
          value={thinking}
          disabled={busy || props.editorBusy === true}
          onValueChange={setThinking}
        />
      </View>
      <View style={styles.actions}>
        <NativeButton
          accessibilityLabel="Cancel Persona generation"
          mode="outlined"
          onPress={cancel}
        >
          Cancel
        </NativeButton>
        <NativeButton
          accessibilityLabel="Surprise me"
          mode="outlined"
          disabled={busy || props.editorBusy === true}
          onPress={() => setIdea(surpriseDescription())}
        >
          Surprise me
        </NativeButton>
        <NativeButton
          accessibilityLabel="Generate Persona profile"
          mode="contained"
          disabled={busy || props.editorBusy === true}
          onPress={generate}
        >
          {busy ? "Generating…" : "Generate"}
        </NativeButton>
      </View>
      {note ? (
        <Text accessibilityLiveRegion="polite" variant="bodySmall">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    padding: 12,
    marginVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
    alignItems: "center",
  },
  flex: { flex: 1 },
  model: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
});
