import {
  Image,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import { RadioButton, Text, TextInput } from "react-native-paper";
import {
  NativeButton,
  NativeDropdown,
  Tappable,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";
import { speechVoices } from "../../platform/speech";
import {
  ACCENT_SWATCHES,
  ANY_MODEL_LABEL,
  clearAccentColor,
  FACE_CROP_COPY,
  FACE_CROP_TITLE,
  PERSONA_MODE_SUBTITLE,
  USE_GLOBAL_SPEED_LABEL,
  WORKFLOW_HELP,
  addOutfit,
  effectiveVoiceSpeed,
  expressionActions,
  expressionGrid,
  expressionRowLabel,
  formatVoiceSpeed,
  importExpressionSprite,
  type PersonaEditorFields,
  type PersonaOutfit,
  type StageCardView,
} from "./stage";
import { BIND_MODELS_LABEL, BIND_MODELS_SUBTITLE } from "./prompts";
import { moveFaceCrop, type FaceCrop } from "./avatar";
import { notifyUnwired } from "../feedback/notice";

export function PersonaStageCard(props: {
  card: StageCardView;
  composer: string;
  busy: boolean;
  onComposer: (text: string) => void;
  onSend: () => void;
  onBack: () => void;
  onEdit: () => void;
  onExpressions: () => void;
  onMemory: () => void;
  onTogglePrompt: () => void;
}) {
  const { card } = props;
  return (
    <View
      accessibilityLabel={`Persona stage ${card.name}`}
      style={styles.stage}
    >
      {card.photoUri ? (
        <Image
          accessible
          accessibilityLabel={`${card.name} photo`}
          source={{ uri: card.photoUri }}
          style={styles.photo}
        />
      ) : null}
      <View style={styles.row}>
        <NativeButton
          accessibilityLabel="Back"
          onPress={props.onBack}
          disabled={props.busy}
        >
          Back
        </NativeButton>
        <NativeButton
          accessibilityLabel="Expressions"
          onPress={props.onExpressions}
          disabled={props.busy}
        >
          Expressions
        </NativeButton>
        <NativeButton
          accessibilityLabel="Memories"
          onPress={props.onMemory}
          disabled={props.busy}
        >
          Memories
        </NativeButton>
        <NativeButton
          accessibilityLabel={`Edit ${card.name}`}
          onPress={props.onEdit}
          disabled={props.busy}
        >
          Edit
        </NativeButton>
      </View>
      <Text variant="headlineSmall">{card.name}</Text>
      <Text numberOfLines={card.expanded ? undefined : 3}>{card.prompt}</Text>
      {card.control ? (
        <NativeButton
          accessibilityLabel={card.control}
          onPress={props.onTogglePrompt}
          disabled={props.busy}
        >
          {card.control}
        </NativeButton>
      ) : null}
      <View style={styles.row}>
        <View
          accessibilityLabel={`${card.colorChip.label} ${card.colorChip.color}`}
          style={[styles.chip, { backgroundColor: card.colorChip.color }]}
        >
          <Text>{card.colorChip.label}</Text>
        </View>
        {card.voiceChip ? (
          <View
            accessibilityLabel={`Voice ${card.voiceChip.name}`}
            style={styles.chip}
          >
            <Text>{card.voiceChip.name}</Text>
          </View>
        ) : null}
      </View>
      <RNTextInput
        accessibilityLabel={card.placeholder}
        placeholder={card.placeholder}
        value={props.composer}
        onChangeText={props.onComposer}
        editable={!props.busy}
        style={styles.composer}
      />
      <NativeButton
        accessibilityLabel={`Send message to ${card.name}`}
        mode="contained"
        disabled={props.busy || props.composer.trim() === ""}
        onPress={props.onSend}
      >
        Send
      </NativeButton>
    </View>
  );
}

export function PersonaEditorExtras(props: {
  fields: PersonaEditorFields;
  busy: boolean;
  modelOptions: readonly { value: string; label: string }[];
  globalVoiceSpeed: number;
  canPickPhoto: boolean;
  showStage?: boolean;
  bindEnabled?: boolean;
  boundConnectionIds?: readonly string[];
  bindChoices?: readonly { id: string; label: string }[];
  onBindChange?: (next: {
    bindEnabled: boolean;
    boundConnectionIds: string[];
  }) => void;
  onChange: (fields: PersonaEditorFields) => void;
  onChooseAvatar: () => void;
  onCrop: () => void;
  onExpressions: () => void;
}) {
  const { fields } = props;
  const patch = (next: Partial<PersonaEditorFields>) =>
    props.onChange({ ...fields, ...next });
  const voiceOptions = [
    { value: "", label: "No voice" },
    ...speechVoices.map((voice) => ({
      value: voice.name,
      label: voice.name,
      detail: voice.description,
    })),
    ...(fields.voice.name &&
    !speechVoices.some((voice) => voice.name === fields.voice.name)
      ? [{ value: fields.voice.name, label: fields.voice.name }]
      : []),
  ];
  const speedValue =
    fields.voice.speed === "global" ? "global" : String(fields.voice.speed);
  const shownSpeed = formatVoiceSpeed(
    effectiveVoiceSpeed(fields.voice, props.globalVoiceSpeed),
  );
  return (
    <View style={styles.stack}>
      <TextInput
        label="Prompt Name"
        accessibilityLabel="Prompt Name"
        value={fields.name}
        maxLength={120}
        onChangeText={(name) => patch({ name })}
        disabled={props.busy}
      />
      <TextInput
        label="Description (optional)"
        accessibilityLabel="About this Persona"
        value={fields.description}
        multiline
        maxLength={4096}
        onChangeText={(description) => patch({ description })}
        disabled={props.busy}
      />
      <TextInput
        label="System prompt"
        accessibilityLabel="System prompt"
        value={fields.prompt}
        multiline
        maxLength={65536}
        onChangeText={(prompt) => patch({ prompt })}
        disabled={props.busy}
      />
      <TextInput
        label="First message"
        accessibilityLabel="First message"
        value={fields.firstMessage}
        placeholder="Optional"
        multiline
        maxLength={4096}
        onChangeText={(firstMessage) => patch({ firstMessage })}
        disabled={props.busy}
      />
      <View style={styles.row}>
        <Text style={styles.flex}>Persona Mode</Text>
        <Switch
          accessibilityLabel="Persona Mode"
          value={fields.personaMode}
          disabled={props.busy}
          onValueChange={(personaMode) => patch({ personaMode })}
        />
      </View>
      <Text variant="bodySmall">{PERSONA_MODE_SUBTITLE}</Text>
      {props.onBindChange ? (
        <>
          <View style={styles.row}>
            <Text style={styles.flex}>{BIND_MODELS_LABEL}</Text>
            <Switch
              accessibilityLabel={BIND_MODELS_LABEL}
              value={props.bindEnabled === true}
              disabled={props.busy}
              onValueChange={(bindEnabled) =>
                props.onBindChange?.({
                  bindEnabled,
                  boundConnectionIds: bindEnabled
                    ? [...(props.boundConnectionIds ?? [])]
                    : [],
                })
              }
            />
          </View>
          <Text variant="bodySmall">{BIND_MODELS_SUBTITLE}</Text>
          {props.bindEnabled ? (
            (props.bindChoices ?? []).length > 0 ? (
              (props.bindChoices ?? []).map((choice) => {
                const checked = (props.boundConnectionIds ?? []).includes(
                  choice.id,
                );
                return (
                  <View key={choice.id} style={styles.row}>
                    <Text style={styles.flex}>{choice.label}</Text>
                    <Switch
                      accessibilityLabel={`Bind ${choice.label}`}
                      value={checked}
                      disabled={props.busy}
                      onValueChange={(on) => {
                        const current = props.boundConnectionIds ?? [];
                        props.onBindChange?.({
                          bindEnabled: true,
                          boundConnectionIds: on
                            ? [...current, choice.id]
                            : current.filter((id) => id !== choice.id),
                        });
                      }}
                    />
                  </View>
                );
              })
            ) : (
              <Text>No saved models to bind.</Text>
            )
          ) : null}
        </>
      ) : null}
      {props.showStage !== false ? (
        <>
          <Text variant="titleSmall">Avatar</Text>
          <View style={styles.row}>
            <NativeButton
              accessibilityLabel="Choose Persona avatar"
              disabled={props.busy || !props.canPickPhoto}
              onPress={props.onChooseAvatar}
            >
              Choose avatar
            </NativeButton>
            {fields.photoAttachmentId ? (
              <NativeButton
                tone="danger"
                accessibilityLabel="Remove Persona avatar"
                disabled={props.busy}
                onPress={() => patch({ photoAttachmentId: null })}
              >
                Remove avatar
              </NativeButton>
            ) : null}
            <NativeButton
              accessibilityLabel={FACE_CROP_TITLE}
              disabled={props.busy || !fields.photoAttachmentId}
              onPress={props.onCrop}
            >
              Choose face for bubbles
            </NativeButton>
          </View>
          <Text variant="titleSmall">Accent Color</Text>
          <View style={styles.swatches}>
            {ACCENT_SWATCHES.map((color) => (
              <Tappable
                key={color}
                accessibilityRole="button"
                accessibilityLabel={`Accent ${color}`}
                accessibilityState={{
                  selected:
                    fields.accentColor.toLowerCase() === color.toLowerCase(),
                }}
                disabled={props.busy}
                onPress={() => patch({ accentColor: color })}
                style={[
                  styles.swatch,
                  { backgroundColor: color },
                  fields.accentColor.toLowerCase() === color.toLowerCase()
                    ? styles.swatchOn
                    : null,
                ]}
              />
            ))}
          </View>
          <TextInput
            label="Custom color"
            accessibilityLabel="Custom color"
            value={fields.accentColor}
            autoCapitalize="characters"
            maxLength={7}
            onChangeText={(accentColor) => patch({ accentColor })}
            disabled={props.busy}
          />
          <NativeButton
            accessibilityLabel="Clear accent color"
            disabled={props.busy}
            onPress={() => patch({ accentColor: clearAccentColor() })}
          >
            Clear
          </NativeButton>
          <TextInput
            label="Profile background color"
            accessibilityLabel="Profile background color"
            value={fields.backgroundColor}
            autoCapitalize="characters"
            maxLength={7}
            onChangeText={(backgroundColor) => patch({ backgroundColor })}
            disabled={props.busy}
          />
          <RadioButton.Group
            value={fields.avatarShape}
            onValueChange={(shape) =>
              patch({ avatarShape: shape === "square" ? "square" : "circle" })
            }
          >
            <RadioButton.Item
              mode="android"
              label="Circle avatar"
              accessibilityLabel={`Circle avatar${fields.avatarShape === "circle" ? ", selected" : ""}`}
              value="circle"
              disabled={props.busy}
            />
            <RadioButton.Item
              mode="android"
              label="Square avatar"
              accessibilityLabel={`Square avatar${fields.avatarShape === "square" ? ", selected" : ""}`}
              value="square"
              disabled={props.busy}
            />
          </RadioButton.Group>
          <NativeButton
            accessibilityLabel="Expressions"
            disabled={props.busy}
            onPress={props.onExpressions}
          >
            {`Expressions, ${expressionRowLabel(fields.sprites)}`}
          </NativeButton>
          <NativeDropdown
            label="Preferred Model"
            value={fields.preferredModelConnectionId ?? "default"}
            options={props.modelOptions.map((option) =>
              option.value === "default"
                ? { ...option, label: ANY_MODEL_LABEL }
                : option,
            )}
            disabled={props.busy}
            onChange={(value) =>
              patch({
                preferredModelConnectionId:
                  value === "default" || value === "" ? null : value,
              })
            }
          />
          <TextInput
            label="Voice provider"
            accessibilityLabel="Voice provider"
            value={fields.voice.providerName}
            onChangeText={(providerName) =>
              patch({ voice: { ...fields.voice, providerName } })
            }
            disabled={props.busy}
          />
          <NativeDropdown
            label="Voice"
            value={fields.voice.name}
            options={voiceOptions}
            disabled={props.busy}
            onChange={(name) => patch({ voice: { ...fields.voice, name } })}
          />
          <TextInput
            label="Voice name"
            accessibilityLabel="Voice name"
            value={fields.voice.name}
            onChangeText={(name) => patch({ voice: { ...fields.voice, name } })}
            disabled={props.busy}
          />
          {fields.voice.name ? (
            <NativeButton
              accessibilityLabel="Clear voice"
              disabled={props.busy}
              onPress={() => patch({ voice: { ...fields.voice, name: "" } })}
            >
              Clear voice
            </NativeButton>
          ) : null}
          <NativeDropdown
            label="Speech Speed"
            value={speedValue}
            options={[
              { value: "global", label: USE_GLOBAL_SPEED_LABEL },
              ...[0.75, 1, 1.15, 1.3, 1.5].map((rate) => ({
                value: String(rate),
                label: formatVoiceSpeed(rate),
              })),
            ]}
            disabled={props.busy}
            onChange={(value) =>
              patch({
                voice: {
                  ...fields.voice,
                  speed: value === "global" ? "global" : Number(value),
                },
              })
            }
          />
          <Text>
            {fields.voice.speed === "global"
              ? `${USE_GLOBAL_SPEED_LABEL}, ${shownSpeed}`
              : shownSpeed}
          </Text>
          <Text variant="titleSmall">ComfyUI workflow</Text>
          <NativeDropdown
            label="ComfyUI workflow"
            value={fields.workflowSource}
            options={[
              { value: "global", label: "Use global setting" },
              { value: "custom", label: "Custom workflow JSON (optional)" },
            ]}
            disabled={props.busy}
            onChange={(value) =>
              patch({
                workflowSource: value === "custom" ? "custom" : "global",
              })
            }
          />
          <NativeButton
            accessibilityLabel="Refresh workflow"
            disabled={props.busy}
            onPress={() => patch({ workflowSource: "global" })}
          >
            Refresh
          </NativeButton>
          <TextInput
            label="Custom workflow JSON (optional)"
            accessibilityLabel="Custom workflow JSON"
            value={fields.workflowJson}
            multiline
            onChangeText={(workflowJson) => patch({ workflowJson })}
            disabled={props.busy}
          />
          <Text variant="bodySmall">{WORKFLOW_HELP}</Text>
        </>
      ) : null}
    </View>
  );
}

export function PersonaExpressionPanel(props: {
  sprites: Record<string, string>;
  outfits: readonly PersonaOutfit[];
  scenePictureUri: string | null;
  busy: boolean;
  canPick: boolean;
  embedded?: boolean;
  onImport: (name: string) => void;
  onOutfit: () => void;
  onScene: () => void;
  onChangeSprites?: (sprites: Record<string, string>) => void;
  onChangeOutfits?: (outfits: PersonaOutfit[]) => void;
  onChangeScene?: (scenePictureUri: string | null) => void;
  onBack?: () => void;
  onGenerate?: (replace: boolean) => void;
}) {
  const grid = expressionGrid(props.sprites);
  const actions = expressionActions();
  return (
    <View accessibilityLabel="Expressions" style={styles.stack}>
      {props.onBack ? (
        <NativeButton
          accessibilityLabel="Back"
          onPress={props.onBack}
          disabled={props.busy}
        >
          Back
        </NativeButton>
      ) : null}
      <Text variant="titleMedium">{grid.label}</Text>
      <Text variant="titleSmall">Outfits</Text>
      <View style={styles.row}>
        {props.outfits.map((outfit) => (
          <View
            key={outfit.id}
            accessibilityLabel={outfit.name}
            style={styles.thumb}
          >
            {outfit.pictureUri ? (
              <Image
                source={{ uri: outfit.pictureUri }}
                style={styles.thumbImage}
              />
            ) : (
              <Text>{outfit.name}</Text>
            )}
          </View>
        ))}
        <NativeButton
          accessibilityLabel={actions[1]?.label ?? "New outfit"}
          disabled={props.busy || !props.canPick}
          onPress={props.onOutfit}
        >
          New outfit
        </NativeButton>
      </View>
      <Text variant="titleSmall">Look in chat</Text>
      <Text>{actions[2]?.label}</Text>
      {props.scenePictureUri ? (
        <Image
          accessibilityLabel="Scene"
          source={{ uri: props.scenePictureUri }}
          style={styles.scene}
        />
      ) : null}
      <NativeButton
        accessibilityLabel="Choose scene picture"
        disabled={props.busy || !props.canPick}
        onPress={props.onScene}
      >
        Choose scene
      </NativeButton>
      <Text variant="titleSmall">Expressions</Text>
      <NativeButton
        accessibilityLabel="Import sprites"
        disabled={props.busy || !props.canPick}
        onPress={() => {
          const name = grid.cells.find(
            (cell) => cell.name && cell.missing,
          )?.name;
          if (name) props.onImport(name);
        }}
      >
        Import sprites
      </NativeButton>
      <NativeButton
        accessibilityLabel="Generate"
        disabled={props.busy || !props.onGenerate}
        onPress={() =>
          props.onGenerate
            ? props.onGenerate(false)
            : notifyUnwired("Generate expressions")
        }
      >
        Generate
      </NativeButton>
      {grid.cells.some((cell) => cell.name && !cell.missing) ? (
        <NativeButton
          accessibilityLabel="Replace existing moods"
          disabled={props.busy || !props.onGenerate}
          onPress={() =>
            props.onGenerate
              ? props.onGenerate(true)
              : notifyUnwired("Regenerate expressions")
          }
        >
          Replace existing
        </NativeButton>
      ) : null}
      <View style={styles.grid}>
        {grid.cells.map((cell, index) => (
          <Tappable
            key={cell.name ?? `missing-${index}`}
            accessibilityRole="button"
            accessibilityLabel={
              cell.name
                ? cell.missing
                  ? `${cell.name}, Missing`
                  : cell.name
                : "Missing"
            }
            disabled={props.busy || !cell.name || !props.canPick}
            onPress={() => {
              if (cell.name) props.onImport(cell.name);
            }}
            style={styles.cell}
          >
            {cell.pictureUri ? (
              <Image
                source={{ uri: cell.pictureUri }}
                style={styles.cellImage}
              />
            ) : (
              <Text>Missing</Text>
            )}
            {cell.name ? <Text>{cell.name}</Text> : null}
          </Tappable>
        ))}
      </View>
    </View>
  );
}

export function applyImportedSprite(
  sprites: Record<string, string>,
  name: string,
  pictureUri: string,
): Record<string, string> {
  return importExpressionSprite(sprites, name, pictureUri);
}

export function applyNewOutfit(
  outfits: readonly PersonaOutfit[],
  pictureUri: string,
): PersonaOutfit[] {
  return addOutfit(outfits, pictureUri);
}

export function PersonaFaceCropPanel(props: {
  photoUri: string;
  crop: FaceCrop;
  busy: boolean;
  onChange: (crop: FaceCrop) => void;
  onDone: () => void;
  onBack: () => void;
}) {
  const nudge = (delta: { scale?: number; dx?: number; dy?: number }) =>
    props.onChange(moveFaceCrop(props.crop, delta));
  return (
    <View accessibilityLabel={FACE_CROP_TITLE} style={styles.stack}>
      <Text variant="titleLarge">{FACE_CROP_TITLE}</Text>
      <Text>{FACE_CROP_COPY}</Text>
      <View style={styles.cropFrame}>
        <Image source={{ uri: props.photoUri }} style={styles.photo} />
      </View>
      <View style={styles.row}>
        <NativeButton
          accessibilityLabel="Zoom out"
          disabled={props.busy}
          onPress={() => nudge({ scale: 1 / 1.15 })}
        >
          Minus
        </NativeButton>
        <NativeButton
          accessibilityLabel="Zoom in"
          disabled={props.busy}
          onPress={() => nudge({ scale: 1.15 })}
        >
          Plus
        </NativeButton>
        <NativeButton
          accessibilityLabel="Move face left"
          disabled={props.busy}
          onPress={() => nudge({ dx: -0.05 })}
        >
          Left
        </NativeButton>
        <NativeButton
          accessibilityLabel="Move face right"
          disabled={props.busy}
          onPress={() => nudge({ dx: 0.05 })}
        >
          Right
        </NativeButton>
        <NativeButton
          accessibilityLabel="Move face up"
          disabled={props.busy}
          onPress={() => nudge({ dy: -0.05 })}
        >
          Up
        </NativeButton>
        <NativeButton
          accessibilityLabel="Move face down"
          disabled={props.busy}
          onPress={() => nudge({ dy: 0.05 })}
        >
          Down
        </NativeButton>
      </View>
      <Text>Bubble preview</Text>
      <View style={styles.bubble}>
        <Image source={{ uri: props.photoUri }} style={styles.bubbleImage} />
      </View>
      <View style={styles.row}>
        <NativeButton
          accessibilityLabel="Back"
          disabled={props.busy}
          onPress={props.onBack}
        >
          Back
        </NativeButton>
        <NativeButton
          accessibilityLabel="Done"
          mode="contained"
          disabled={props.busy}
          onPress={props.onDone}
        >
          Done
        </NativeButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { gap: 12 },
  stack: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
  photo: { width: "100%", height: 220, borderRadius: 12 },
  chip: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  composer: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#5c6672",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatch: { width: 36, height: 36, borderRadius: 18 },
  swatchOn: { borderWidth: 3, borderColor: "#171717" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: {
    width: 96,
    minHeight: 72,
    padding: 6,
    borderWidth: 1,
    borderColor: "#5c6672",
    borderRadius: 8,
    gap: 4,
  },
  cellImage: { width: 84, height: 48, borderRadius: 4 },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#5c6672",
  },
  thumbImage: { width: 72, height: 72, borderRadius: 8 },
  scene: { width: "100%", height: 120, borderRadius: 8 },
  cropFrame: { borderRadius: 12, overflow: "hidden" },
  bubble: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: "hidden",
  },
  bubbleImage: { width: 72, height: 72 },
});
