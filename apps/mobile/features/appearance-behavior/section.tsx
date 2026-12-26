import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Dialog, Portal, Text, useTheme } from "react-native-paper";
import {
  VisibleButton as Button,
  useWorkspaceLayout,
  Tappable,
  VisibleSwitch as Switch,
  VisibleSegmentedButtons as SegmentedButtons,
} from "@locallab/ui-native-primitives";
import type { MD3Theme } from "react-native-paper";
import { useAppTheme } from "../themes/provider";
import { useAppearanceBehavior } from "./provider";
import {
  APPEARANCE_SCROLL_IDS,
  EXPRESSION_OPTIONS,
  GLASS_SUBTITLE,
  LOW_BATTERY_SUBTITLE,
  OUTFIT_OPTIONS,
  PICTURE_ROW_IDS,
  applyOutfitReview,
  lookAndFeelCopy,
  reviewOutfitChange,
  type EnterKeyMode,
  type ExpressionMode,
  type GlobalLook,
  type OutfitChange,
  type SpritePosition,
  type SpriteSize,
} from "./look";

async function pickImage(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 1,
  });
  if (result.canceled) return null;
  return result.assets[0]?.uri ?? null;
}

/** Settings Appearance is one scroll: look, theme, battery, glass, wallpaper, pictures, and behavior. */
export function AppearanceBehaviorSection() {
  const theme = useTheme();
  const { phone } = useWorkspaceLayout();
  const styles = StyleSheet.create(createStyles(theme, phone));
  const settings = useAppTheme();
  const { look, updateLook } = useAppearanceBehavior();
  const [pendingOutfit, setPendingOutfit] = useState<string | null>(null);
  const [expressionOpen, setExpressionOpen] = useState(false);
  const [outfitOpen, setOutfitOpen] = useState(false);
  const feel = lookAndFeelCopy(
    settings.themeId,
    settings.customThemes.find((item) => item.id === settings.themeId)?.name,
  );
  const patch = (next: Partial<GlobalLook>) => {
    void updateLook(next);
  };
  const chooseAi = async () => {
    const uri = await pickImage();
    if (!uri) return;
    const review = reviewOutfitChange(
      look.outfitChanges,
      look.aiAvatarUri,
      uri,
    );
    if (review.phase === "confirm") {
      setPendingOutfit(uri);
      return;
    }
    const picture = applyOutfitReview(look.aiAvatarUri, review, true);
    patch({ aiAvatarUri: picture });
  };
  return (
    <View testID="appearance-scroll">
      {APPEARANCE_SCROLL_IDS.map((id) => {
        if (id === "look-and-feel") {
          return (
            <Tappable
              key={id}
              accessibilityRole="button"
              accessibilityLabel="Look and feel"
              onPress={() => settings.openThemeEditor()}
              style={styles.row}
              testID="appearance-row-look-and-feel"
            >
              <View style={styles.copy}>
                <Text style={styles.label}>Look & feel</Text>
                <Text style={styles.hint}>{feel.subtitle}</Text>
              </View>
              <Text>{feel.value}</Text>
            </Tappable>
          );
        }
        if (id === "theme") {
          return (
            <View key={id} testID="appearance-row-theme">
              <Text style={styles.label}>Theme</Text>
              <SegmentedButtons
                value={settings.themePreference}
                onValueChange={(value) => {
                  void settings.setThemePreference(
                    value as "system" | "light" | "dark",
                  );
                }}
                buttons={(["system", "light", "dark"] as const).map(
                  (value) => ({
                    value,
                    label: value[0]!.toUpperCase() + value.slice(1),
                    accessibilityLabel: `Use ${value} app theme`,
                  }),
                )}
              />
            </View>
          );
        }
        if (id === "low-battery") {
          return (
            <View
              key={id}
              style={styles.row}
              testID="appearance-row-low-battery"
            >
              <View style={styles.copy}>
                <Text style={styles.label}>Low battery mode</Text>
                <Text style={styles.hint}>{LOW_BATTERY_SUBTITLE}</Text>
              </View>
              <Switch
                value={look.lowBattery}
                onValueChange={(lowBattery) => patch({ lowBattery })}
                accessibilityLabel="Low battery mode"
              />
            </View>
          );
        }
        if (id === "glass") {
          return (
            <View key={id} style={styles.row} testID="appearance-row-glass">
              <View style={styles.copy}>
                <Text style={styles.label}>Glass effects</Text>
                <Text style={styles.hint}>{GLASS_SUBTITLE}</Text>
              </View>
              <Switch
                value={look.glass}
                onValueChange={(glass) => patch({ glass })}
                accessibilityLabel="Glass effects"
              />
            </View>
          );
        }
        if (id === "wallpaper") {
          return (
            <View key={id} testID="appearance-row-wallpaper">
              <View
                style={[
                  styles.preview,
                  { backgroundColor: theme.colors.surfaceVariant },
                ]}
              >
                {look.wallpaperUri ? (
                  <Image
                    source={{ uri: look.wallpaperUri }}
                    style={styles.previewImage}
                  />
                ) : null}
                <View
                  style={[
                    styles.dim,
                    { backgroundColor: `rgba(0,0,0,${look.wallpaperDim})` },
                  ]}
                />
              </View>
              <View style={styles.row}>
                <View style={styles.copy}>
                  <Text style={styles.label}>Wallpaper</Text>
                  <Text style={styles.hint}>Photo behind every chat</Text>
                </View>
                <Button
                  compact
                  onPress={() => {
                    void pickImage().then((uri) => {
                      if (uri) patch({ wallpaperUri: uri });
                    });
                  }}
                >
                  Photo
                </Button>
              </View>
              <Stepper
                label="Dim wallpaper"
                value={`${Math.round(look.wallpaperDim * 100)}%`}
                hint="How dark to make the wallpaper behind your chat."
                onMinus={() =>
                  patch({
                    wallpaperDim: Math.max(
                      0,
                      Math.round((look.wallpaperDim - 0.05) * 100) / 100,
                    ),
                  })
                }
                onPlus={() =>
                  patch({
                    wallpaperDim: Math.min(
                      0.8,
                      Math.round((look.wallpaperDim + 0.05) * 100) / 100,
                    ),
                  })
                }
              />
            </View>
          );
        }
        if (id === "pictures") {
          return (
            <View key={id} testID="appearance-row-pictures">
              <Text accessibilityRole="header" style={styles.header}>
                Pictures
              </Text>
              {PICTURE_ROW_IDS.map((row) => (
                <PictureRow
                  key={row}
                  row={row}
                  look={look}
                  patch={patch}
                  onPickYou={() => {
                    void pickImage().then((uri) => {
                      if (uri) patch({ userAvatarUri: uri });
                    });
                  }}
                  onPickAi={() => {
                    void chooseAi();
                  }}
                  onClearAi={() => patch({ aiAvatarUri: null })}
                  expressionOpen={expressionOpen}
                  setExpressionOpen={setExpressionOpen}
                  outfitOpen={outfitOpen}
                  setOutfitOpen={setOutfitOpen}
                />
              ))}
              <View style={styles.messagePreview}>
                <Text style={{ fontSize: look.textSize }}>
                  Hello! This is how your chat messages will look.
                </Text>
                <Text style={{ fontSize: look.buttonSize }}>
                  Copy · Speak · Regenerate
                </Text>
              </View>
            </View>
          );
        }
        if (id === "follow-replies") {
          return (
            <SwitchRow
              key={id}
              testID="appearance-row-follow-replies"
              label="Follow new replies"
              hint="Keep the chat at the latest words as they appear."
              value={look.followReplies}
              onValueChange={(followReplies) => patch({ followReplies })}
            />
          );
        }
        if (id === "suggestions") {
          return (
            <SwitchRow
              key={id}
              testID="appearance-row-suggestions"
              label="New chat suggestions"
              hint="Show scrolling prompt pills on empty chats."
              value={look.suggestions}
              onValueChange={(suggestions) => patch({ suggestions })}
            />
          );
        }
        if (id === "legacy-composer") {
          return (
            <SwitchRow
              key={id}
              testID="appearance-row-legacy-composer"
              label="Legacy message input"
              hint="Use the classic compact composer instead of the new shine input."
              value={look.legacyComposer}
              onValueChange={(legacyComposer) => patch({ legacyComposer })}
            />
          );
        }
        return (
          <View key={id} testID="appearance-row-enter-key">
            <Text style={styles.label}>Enter key</Text>
            <Text style={styles.hint}>
              Send on a computer keyboard, new line on phone.
            </Text>
            <SegmentedButtons
              value={look.enterKey}
              onValueChange={(value) =>
                patch({ enterKey: value as EnterKeyMode })
              }
              buttons={[
                {
                  value: "auto",
                  label: "Auto",
                  accessibilityLabel: "Enter key Auto",
                },
                {
                  value: "send",
                  label: "Send",
                  accessibilityLabel: "Enter key Send",
                },
                {
                  value: "newline",
                  label: "New line",
                  accessibilityLabel: "Enter key New line",
                },
              ]}
            />
          </View>
        );
      })}
      <Portal>
        <Dialog
          visible={pendingOutfit !== null}
          onDismiss={() => setPendingOutfit(null)}
        >
          <Dialog.Title>Change this picture?</Dialog.Title>
          <Dialog.Content>
            <Text>
              Ask first waits for a yes before the character picture changes.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPendingOutfit(null)}>Not now</Button>
            <Button
              onPress={() => {
                const review = reviewOutfitChange(
                  "ask-first",
                  look.aiAvatarUri,
                  pendingOutfit,
                );
                patch({
                  aiAvatarUri: applyOutfitReview(
                    look.aiAvatarUri,
                    review,
                    true,
                  ),
                });
                setPendingOutfit(null);
              }}
            >
              Change picture
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

function SwitchRow({
  label,
  hint,
  value,
  onValueChange,
  testID,
}: {
  label: string;
  hint: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        minHeight: 44,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.colors.onSurface }}>{label}</Text>
        <Text style={{ color: theme.colors.onSurfaceVariant }}>{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
      />
    </View>
  );
}

function Stepper({
  label,
  value,
  hint,
  onMinus,
  onPlus,
}: {
  label: string;
  value: string;
  hint?: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={{ paddingVertical: 8 }}>
      <Text>
        {label} {value}
      </Text>
      {hint ? <Text>{hint}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          compact
          accessibilityLabel={`Decrease ${label}`}
          onPress={onMinus}
        >
          −
        </Button>
        <Button
          compact
          accessibilityLabel={`Increase ${label}`}
          onPress={onPlus}
        >
          +
        </Button>
      </View>
    </View>
  );
}

function PictureRow({
  row,
  look,
  patch,
  onPickYou,
  onPickAi,
  onClearAi,
  expressionOpen,
  setExpressionOpen,
  outfitOpen,
  setOutfitOpen,
}: {
  row: (typeof PICTURE_ROW_IDS)[number];
  look: GlobalLook;
  patch: (next: Partial<GlobalLook>) => void;
  onPickYou: () => void;
  onPickAi: () => void;
  onClearAi: () => void;
  expressionOpen: boolean;
  setExpressionOpen: (open: boolean) => void;
  outfitOpen: boolean;
  setOutfitOpen: (open: boolean) => void;
}) {
  if (row === "hide-pictures") {
    return (
      <SwitchRow
        testID="picture-hide"
        label="Hide pictures"
        hint="Remove avatar icons from chat messages."
        value={look.hidePictures}
        onValueChange={(hidePictures) => patch({ hidePictures })}
      />
    );
  }
  if (row === "face-at-top") {
    return (
      <SwitchRow
        testID="picture-face"
        label="Face at the top"
        hint="Show a small picture in the chat header."
        value={look.faceAtTop}
        onValueChange={(faceAtTop) => patch({ faceAtTop })}
      />
    );
  }
  if (row === "picture-above") {
    return (
      <SwitchRow
        testID="picture-above"
        label="Picture above messages"
        hint="Place the face on top of the bubble."
        value={look.pictureAboveMessages}
        onValueChange={(pictureAboveMessages) =>
          patch({ pictureAboveMessages })
        }
      />
    );
  }
  if (row === "picture-size") {
    return (
      <Stepper
        label="Picture size"
        value={`Size ${look.pictureSize}`}
        onMinus={() =>
          patch({ pictureSize: Math.max(16, look.pictureSize - 2) })
        }
        onPlus={() =>
          patch({ pictureSize: Math.min(72, look.pictureSize + 2) })
        }
      />
    );
  }
  if (row === "you") {
    return (
      <View style={{ paddingVertical: 8 }}>
        <Text>You</Text>
        <Text>How you look in chats.</Text>
        <Button compact onPress={onPickYou}>
          {look.userAvatarUri ? "Change" : "Choose"}
        </Button>
      </View>
    );
  }
  if (row === "ai") {
    return (
      <View style={{ paddingVertical: 8 }}>
        <Text>AI</Text>
        <Text>Default look for the AI.</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button compact onPress={onPickAi}>
            {look.aiAvatarUri ? "Change" : "Choose"}
          </Button>
          {look.aiAvatarUri ? (
            <Button compact onPress={onClearAi}>
              Clear
            </Button>
          ) : null}
        </View>
      </View>
    );
  }
  if (row === "expressions") {
    const label =
      EXPRESSION_OPTIONS.find((option) => option.value === look.expressions)
        ?.label ?? "Both";
    return (
      <View>
        <Text>Character expressions</Text>
        <Button
          mode="outlined"
          accessibilityLabel="Character expressions"
          onPress={() => setExpressionOpen(!expressionOpen)}
        >
          {label}
        </Button>
        {expressionOpen
          ? EXPRESSION_OPTIONS.map((option) => (
              <Button
                key={option.value}
                compact
                onPress={() => {
                  patch({ expressions: option.value as ExpressionMode });
                  setExpressionOpen(false);
                }}
              >
                {option.label}
              </Button>
            ))
          : null}
      </View>
    );
  }
  if (row === "sprite-size") {
    return (
      <View>
        <Text>Sprite size</Text>
        <SegmentedButtons
          value={look.spriteSize}
          onValueChange={(value) => patch({ spriteSize: value as SpriteSize })}
          buttons={[
            { value: "small", label: "Small" },
            { value: "medium", label: "Medium" },
            { value: "large", label: "Large" },
          ]}
        />
      </View>
    );
  }
  if (row === "sprite-position") {
    return (
      <View>
        <Text>Sprite position</Text>
        <SegmentedButtons
          value={look.spritePosition}
          onValueChange={(value) =>
            patch({ spritePosition: value as SpritePosition })
          }
          buttons={[
            { value: "left", label: "Left" },
            { value: "right", label: "Right" },
          ]}
        />
      </View>
    );
  }
  if (row === "outfit-changes") {
    const label =
      OUTFIT_OPTIONS.find((option) => option.value === look.outfitChanges)
        ?.label ?? "Ask first";
    return (
      <View>
        <Text>Outfit changes</Text>
        <Text>The character changes clothes when the story calls for it.</Text>
        <Button
          mode="outlined"
          accessibilityLabel="Outfit changes"
          onPress={() => setOutfitOpen(!outfitOpen)}
        >
          {label}
        </Button>
        {outfitOpen
          ? OUTFIT_OPTIONS.map((option) => (
              <Button
                key={option.value}
                compact
                onPress={() => {
                  patch({ outfitChanges: option.value as OutfitChange });
                  setOutfitOpen(false);
                }}
              >
                {option.label}
              </Button>
            ))
          : null}
      </View>
    );
  }
  if (row === "show-look") {
    return (
      <SwitchRow
        testID="picture-show-look"
        label="Show the character its own look"
        hint="Shares the persona's picture with the A.I. model. Vision models get it when a chat starts and when the outfit changes."
        value={look.showCharacterItsLook}
        onValueChange={(showCharacterItsLook) =>
          patch({ showCharacterItsLook })
        }
      />
    );
  }
  if (row === "create-missing") {
    return (
      <SwitchRow
        testID="picture-create-missing"
        label="Create missing expressions while chatting"
        hint="After a reply with a new mood, your image server makes that expression."
        value={look.createMissingExpressions}
        onValueChange={(createMissingExpressions) =>
          patch({ createMissingExpressions })
        }
      />
    );
  }
  if (row === "full-width") {
    return (
      <SwitchRow
        testID="picture-full-width"
        label="Full-width replies"
        hint="Your messages stay in a bubble. Assistant text uses the whole row."
        value={look.fullWidthReplies}
        onValueChange={(fullWidthReplies) => patch({ fullWidthReplies })}
      />
    );
  }
  if (row === "text-size") {
    return (
      <Stepper
        label="Text size"
        value={String(look.textSize)}
        onMinus={() => patch({ textSize: Math.max(10, look.textSize - 1) })}
        onPlus={() => patch({ textSize: Math.min(28, look.textSize + 1) })}
      />
    );
  }
  return (
    <Stepper
      label="Button size"
      value={String(look.buttonSize)}
      onMinus={() => patch({ buttonSize: Math.max(10, look.buttonSize - 1) })}
      onPlus={() => patch({ buttonSize: Math.min(28, look.buttonSize + 1) })}
    />
  );
}

function createStyles(theme: MD3Theme, phone: boolean) {
  return {
    header: {
      fontSize: 14,
      fontWeight: "600" as const,
      color: theme.colors.onSurface,
      marginTop: phone ? 12 : 16,
      marginBottom: 8,
    },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      minHeight: 44,
      gap: 8,
      paddingVertical: 8,
    },
    copy: { flex: 1 },
    label: { color: theme.colors.onSurface },
    hint: { color: theme.colors.onSurfaceVariant },
    preview: { height: 96, borderRadius: 12, overflow: "hidden" as const },
    previewImage: { width: "100%" as const, height: 96 },
    dim: {
      position: "absolute" as const,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    messagePreview: {
      marginTop: 8,
      padding: 12,
      borderRadius: 12,
      backgroundColor: theme.colors.surfaceVariant,
      gap: 8,
    },
  };
}
