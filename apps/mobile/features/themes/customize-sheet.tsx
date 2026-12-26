import { useState } from "react";
import { Image, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Text, TextInput } from "react-native-paper";
import {
  VisibleButton as Button,
  VisibleSegmentedButtons as SegmentedButtons,
} from "@locallab/ui-native-primitives";
import { useAppearanceBehavior } from "../appearance-behavior/provider";
import {
  defaultChatCustomize,
  setCustomWallpaper,
  useGlobalWallpaper,
  visibleWallpaper,
  type ChatCustomize,
  type ChatFont,
} from "../appearance-behavior/look";
import { THEME_FONTS } from "./studio";
import { PhoneSheet } from "./phone-sheet";

const FONTS: ChatFont[] = ["System Default", ...THEME_FONTS];

async function pickImage(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 1,
  });
  if (result.canceled) return null;
  return result.assets[0]?.uri ?? null;
}

/** Per-chat appearance. Using global restores the shared wallpaper. */
export function CustomizeChatSheet({
  visible,
  conversationId,
  onClose,
}: {
  visible: boolean;
  conversationId: string;
  onClose: () => void;
}) {
  const appearance = useAppearanceBehavior();
  const [draft, setDraft] = useState<ChatCustomize>(
    () => appearance.chatCustomize(conversationId) ?? defaultChatCustomize(),
  );
  const wallpaper = visibleWallpaper(
    {
      uri: appearance.look.wallpaperUri,
      dim: appearance.look.wallpaperDim,
    },
    draft,
  );
  const save = (next: ChatCustomize) => {
    setDraft(next);
    void appearance.setChatCustomize(conversationId, next);
  };
  return (
    <PhoneSheet
      visible={visible}
      onClose={onClose}
      testID="customize-chat"
      title="Customize Chat"
      closeLabel="Close customize chat"
    >
      <Text>Override global appearance settings for this chat.</Text>
      <View
        testID="customize-background"
        style={{
          height: 120,
          borderRadius: 12,
          overflow: "hidden",
          marginVertical: 12,
          backgroundColor: draft.assistantBubble,
        }}
      >
        {wallpaper.uri ? (
          <Image
            source={{ uri: wallpaper.uri }}
            style={{ width: "100%", height: 120 }}
          />
        ) : null}
        <View
          pointerEvents="none"
          testID="customize-dim"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: `rgba(0,0,0,${wallpaper.dim})`,
          }}
        />
      </View>
      <SegmentedButtons
        value={draft.background.kind}
        onValueChange={(value) => {
          if (value === "global") {
            save(useGlobalWallpaper(draft));
            return;
          }
          void pickImage().then((uri) => {
            if (uri) save(setCustomWallpaper(draft, uri, draft.dim));
          });
        }}
        buttons={[
          { value: "global", label: "Using global" },
          { value: "custom", label: "Set Custom" },
        ]}
      />
      <Text style={{ marginTop: 12 }}>
        Dim wallpaper {Math.round(draft.dim * 100)}%
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          compact
          onPress={() =>
            save({
              ...draft,
              dim: Math.max(0, Math.round((draft.dim - 0.05) * 100) / 100),
            })
          }
        >
          −
        </Button>
        <Button
          compact
          onPress={() =>
            save({
              ...draft,
              dim: Math.min(0.8, Math.round((draft.dim + 0.05) * 100) / 100),
            })
          }
        >
          +
        </Button>
      </View>
      <AvatarRow
        label="User Avatar"
        value={draft.userAvatar.kind === "global" ? "Using global" : "Custom"}
        onPress={() => {
          void pickImage().then((uri) => {
            if (uri) save({ ...draft, userAvatar: { kind: "custom", uri } });
          });
        }}
        onGlobal={() => save({ ...draft, userAvatar: { kind: "global" } })}
      />
      <AvatarRow
        label="Assistant Avatar"
        value={
          draft.assistantAvatar.kind === "global" ? "Using global" : "Custom"
        }
        onPress={() => {
          void pickImage().then((uri) => {
            if (uri)
              save({ ...draft, assistantAvatar: { kind: "custom", uri } });
          });
        }}
        onGlobal={() => save({ ...draft, assistantAvatar: { kind: "global" } })}
      />
      <Text style={{ marginTop: 12 }}>Chat Font</Text>
      <SegmentedButtons
        value={draft.font}
        onValueChange={(value) => save({ ...draft, font: value as ChatFont })}
        buttons={FONTS.map((font) => ({
          value: font,
          label: font === "System Default" ? "System" : font,
        }))}
      />
      <View
        style={{
          marginTop: 12,
          alignSelf: "flex-start",
          backgroundColor: draft.assistantBubble,
          borderRadius: 16,
          padding: 12,
        }}
      >
        <Text style={{ color: draft.assistantText }}>
          Hello! How can I assist you today?
        </Text>
      </View>
      {(
        [
          ["userBubble", "User Bubble"],
          ["userText", "User Text"],
          ["assistantBubble", "Assistant Bubble"],
          ["assistantText", "Assistant Text"],
        ] as const
      ).map(([key, label]) => (
        <TextInput
          key={key}
          label={label}
          value={draft[key]}
          autoCapitalize="none"
          onChangeText={(value) => save({ ...draft, [key]: value })}
        />
      ))}
    </PhoneSheet>
  );
}

function AvatarRow({
  label,
  value,
  onPress,
  onGlobal,
}: {
  label: string;
  value: string;
  onPress: () => void;
  onGlobal: () => void;
}) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text>{label}</Text>
      <Text>{value}</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button compact onPress={onPress}>
          Choose
        </Button>
        <Button compact onPress={onGlobal}>
          Using global
        </Button>
      </View>
    </View>
  );
}
