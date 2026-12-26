import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Dialog, Portal, Text, useTheme } from "react-native-paper";
import {
  VisibleButton as Button,
  SettingChoiceRow as ChoiceRow,
  SettingGroup,
  SettingRow,
  SettingStepperRow as Stepper,
  SettingSwitchRow as SwitchRow,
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
    <View testID="appearance-scroll" style={styles.scroll}>
      {APPEARANCE_SCROLL_IDS.map((id) => {
        if (id === "look-and-feel") {
          return (
            <Tappable
              key={id}
              accessibilityRole="button"
              accessibilityLabel="Look and feel"
              onPress={() => settings.openThemeEditor()}
              style={styles.linkRow}
              testID="appearance-row-look-and-feel"
            >
              <View style={styles.copy}>
                <Text style={styles.label}>Look & feel</Text>
                <Text style={styles.hint}>{feel.subtitle}</Text>
              </View>
              <Text style={styles.label}>{feel.value} ›</Text>
            </Tappable>
          );
        }
        if (id === "theme") {
          return (
            <View key={id} style={styles.group} testID="appearance-row-theme">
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
            <View
              key={id}
              style={styles.group}
              testID="appearance-row-wallpaper"
            >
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
            <View
              key={id}
              style={styles.pictures}
              testID="appearance-row-pictures"
            >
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
          <View key={id} style={styles.group} testID="appearance-row-enter-key">
            <View>
              <Text style={styles.label}>Enter key</Text>
              <Text style={styles.hint}>
                Send on a computer keyboard, new line on phone.
              </Text>
            </View>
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

function PictureRow({
  row,
  look,
  patch,
  onPickYou,
  onPickAi,
  onClearAi,
}: {
  row: (typeof PICTURE_ROW_IDS)[number];
  look: GlobalLook;
  patch: (next: Partial<GlobalLook>) => void;
  onPickYou: () => void;
  onPickAi: () => void;
  onClearAi: () => void;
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
      <SettingRow label="You" hint="How you look in chats.">
        <Button compact onPress={onPickYou}>
          {look.userAvatarUri ? "Change" : "Choose"}
        </Button>
      </SettingRow>
    );
  }
  if (row === "ai") {
    return (
      <SettingRow label="AI" hint="Default look for the AI.">
        <Button compact onPress={onPickAi}>
          {look.aiAvatarUri ? "Change" : "Choose"}
        </Button>
        {look.aiAvatarUri ? (
          <Button compact onPress={onClearAi}>
            Clear
          </Button>
        ) : null}
      </SettingRow>
    );
  }
  if (row === "expressions") {
    return (
      <ChoiceRow
        label="Character expressions"
        value={look.expressions}
        options={
          EXPRESSION_OPTIONS as readonly {
            value: ExpressionMode;
            label: string;
          }[]
        }
        onChange={(expressions) => patch({ expressions })}
      />
    );
  }
  if (row === "sprite-size") {
    return (
      <SettingGroup label="Sprite size">
        <SegmentedButtons
          value={look.spriteSize}
          onValueChange={(value) => patch({ spriteSize: value as SpriteSize })}
          buttons={[
            { value: "small", label: "Small" },
            { value: "medium", label: "Medium" },
            { value: "large", label: "Large" },
          ]}
        />
      </SettingGroup>
    );
  }
  if (row === "sprite-position") {
    return (
      <SettingGroup label="Sprite position">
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
      </SettingGroup>
    );
  }
  if (row === "outfit-changes") {
    return (
      <ChoiceRow
        label="Outfit changes"
        hint="The character changes clothes when the story calls for it."
        value={look.outfitChanges}
        options={
          OUTFIT_OPTIONS as readonly { value: OutfitChange; label: string }[]
        }
        onChange={(outfitChanges) => patch({ outfitChanges })}
      />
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
    scroll: { gap: 18 },
    group: { gap: 8 },
    pictures: { gap: 14 },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      minHeight: 44,
      gap: 12,
    },
    linkRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      minHeight: 44,
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: 12,
    },
    copy: { flex: 1, gap: 2 },
    label: { color: theme.colors.onSurface, fontSize: 16, lineHeight: 22 },
    hint: {
      color: theme.colors.onSurfaceVariant,
      fontSize: 14,
      lineHeight: 20,
    },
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
