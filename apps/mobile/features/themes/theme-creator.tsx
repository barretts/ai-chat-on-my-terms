import { useState } from "react";
import { View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Text, TextInput } from "react-native-paper";
import {
  VisibleButton as Button,
  Tappable,
  VisibleSwitch as Switch,
  VisibleSegmentedButtons as SegmentedButtons,
} from "@locallab/ui-native-primitives";
import { openMobileDatabase } from "../../platform/database-open";
import { saveStudioRecord } from "./index";
import { useAppTheme } from "./provider";
import {
  COMMUNITY_LATER_NOTE,
  CREATOR_BUBBLES,
  CREATOR_TABS,
  ICON_SLOTS,
  SEED_COLOR,
  THEME_FONTS,
  autoColorsFromSeed,
  changedIconSlots,
  composerSendGlyph,
  createThemeDraft,
  creatorPreview,
  myThemeList,
  publishSendGlyph,
  replaceIcon,
  saveDraftToLibrary,
  themeFromDraft,
  type CreatorBubble,
  type ThemeDraft,
  type ThemeFontName,
} from "./studio";
import { useAnnouncedState } from "../feedback/notice";

/** My Themes plus the creator. Community browse stays out. */
export function ThemeStudio() {
  const settings = useAppTheme();
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<(typeof CREATOR_TABS)[number]>("Colors");
  const [draft, setDraft] = useState<ThemeDraft>(() => createThemeDraft());
  const [message, setMessage] = useAnnouncedState("");
  const rows = myThemeList(
    settings.customThemes.map((theme) => ({
      id: theme.id,
      name: theme.name,
      description: "",
    })),
  );
  const preview = creatorPreview(draft);
  async function save() {
    if (!draft.name.trim() || !draft.description.trim()) {
      setMessage("Theme name and description are required.");
      return;
    }
    const saved = saveDraftToLibrary([], { ...draft, saved: true });
    const theme = themeFromDraft({ ...draft, saved: true });
    const result = await settings.saveCustomTheme(theme);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    const db = await openMobileDatabase();
    await saveStudioRecord(db, theme.id, {
      ...draft,
      saved: true,
      icons: draft.icons,
    });
    await settings.setThemeId(saved.selectedId);
    publishSendGlyph(draft.icons.send ?? null);
    setMessage(`Saved ${theme.name}.`);
    setCreating(false);
  }
  if (!creating) {
    return (
      <View testID="my-themes">
        <Text accessibilityRole="header">My Themes</Text>
        {rows.map((theme) => (
          <Tappable
            key={theme.id}
            accessibilityRole="button"
            accessibilityLabel={theme.name}
            accessibilityState={{ selected: settings.themeId === theme.id }}
            onPress={() => {
              void settings.setThemeId(theme.id);
              if (theme.id === "builtin" || theme.id === "messenger") {
                publishSendGlyph(null);
              }
            }}
            style={{ paddingVertical: 10 }}
            testID={`my-theme-${theme.id}`}
          >
            <Text>
              {settings.themeId === theme.id ? "✓ " : ""}
              {theme.name}
              {theme.builtIn ? " · built-in" : ""}
            </Text>
            <Text>{theme.description}</Text>
          </Tappable>
        ))}
        <Button
          mode="contained"
          accessibilityLabel="Create theme"
          onPress={() => {
            setDraft(createThemeDraft(SEED_COLOR));
            setTab("Colors");
            setCreating(true);
          }}
          style={{ marginTop: 12 }}
        >
          Create
        </Button>
        <Text style={{ marginTop: 16 }}>{COMMUNITY_LATER_NOTE}</Text>
      </View>
    );
  }
  return (
    <View testID="theme-creator">
      <SegmentedButtons
        value={tab}
        onValueChange={(value) =>
          setTab(value as (typeof CREATOR_TABS)[number])
        }
        buttons={CREATOR_TABS.map((name) => ({
          value: name,
          label: name,
          accessibilityLabel: `Theme ${name}`,
        }))}
      />
      {tab === "Colors" ? (
        <View>
          <TextInput
            label="Theme Name"
            placeholder="My Theme"
            value={draft.name}
            onChangeText={(name) =>
              setDraft((current) => ({ ...current, name }))
            }
          />
          <TextInput
            label="Description"
            value={draft.description}
            onChangeText={(description) =>
              setDraft((current) => ({ ...current, description }))
            }
          />
          <TextInput
            label="Author"
            value={draft.author}
            onChangeText={(author) =>
              setDraft((current) => ({ ...current, author }))
            }
          />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text>
              {draft.dark
                ? "Designing for dark mode."
                : "Designing for light mode."}
            </Text>
            <Switch
              value={draft.dark}
              accessibilityLabel="Dark Theme"
              onValueChange={(dark) =>
                setDraft((current) => ({
                  ...current,
                  dark,
                  colors: autoColorsFromSeed(current.seed, dark),
                }))
              }
            />
          </View>
          <TextInput
            label="Seed Color"
            value={draft.seed}
            autoCapitalize="none"
            onChangeText={(seed) =>
              setDraft((current) => ({
                ...current,
                seed,
                colors: /^#[0-9a-fA-F]{6}$/.test(seed)
                  ? autoColorsFromSeed(seed.toLowerCase(), current.dark)
                  : current.colors,
              }))
            }
          />
          {(
            [
              ["userBubble", "User Bubble"],
              ["userText", "User Bubble Text"],
              ["assistantBubble", "Assistant Bubble"],
              ["assistantText", "Assistant Bubble Text"],
              ["scaffold", "Scaffold Background"],
              ["settingsTiles", "Settings List Tiles"],
            ] as const
          ).map(([key, label]) => (
            <Text key={key} testID={`seed-color-${key}`}>
              {label} {draft.colors[key].hex}{" "}
              {draft.colors[key].source === "auto"
                ? "Auto from seed"
                : "Custom"}
            </Text>
          ))}
          <Button
            compact
            onPress={() =>
              setDraft((current) => ({
                ...current,
                gradient: current.gradient ?? {
                  from: current.seed,
                  to: "#ffffff",
                  angleDegrees: 135,
                },
              }))
            }
          >
            + Add
          </Button>
        </View>
      ) : null}
      {tab === "Style" ? (
        <View>
          <Text>Bubble Style</Text>
          <SegmentedButtons
            value={draft.bubbleStyle}
            onValueChange={(value) =>
              setDraft((current) => ({
                ...current,
                bubbleStyle: value as CreatorBubble,
              }))
            }
            buttons={CREATOR_BUBBLES.map((style) => ({
              value: style,
              label: style,
            }))}
          />
          <Text>Font Family</Text>
          {THEME_FONTS.map((font) => (
            <Tappable
              key={font}
              accessibilityRole="button"
              accessibilityState={{ selected: draft.font === font }}
              onPress={() =>
                setDraft((current) => ({
                  ...current,
                  font: font as ThemeFontName,
                }))
              }
            >
              <Text>
                {draft.font === font ? "✓ " : ""}
                {font}
              </Text>
            </Tappable>
          ))}
          <View
            style={{ flexDirection: "row", justifyContent: "space-between" }}
          >
            <View>
              <Text>Show Profile Images</Text>
              <Text>Display avatars in conversation list and chat.</Text>
            </View>
            <Switch
              value={draft.showProfileImages}
              onValueChange={(showProfileImages) =>
                setDraft((current) => ({ ...current, showProfileImages }))
              }
              accessibilityLabel="Show Profile Images"
            />
          </View>
          <Text>
            Avatar Size{" "}
            {draft.avatarSize < 0.34
              ? "Smaller"
              : draft.avatarSize > 0.66
                ? "Larger"
                : "Default"}
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              compact
              onPress={() =>
                setDraft((current) => ({
                  ...current,
                  avatarSize: Math.max(
                    0,
                    Math.round((current.avatarSize - 0.1) * 10) / 10,
                  ),
                }))
              }
            >
              Smaller
            </Button>
            <Button
              compact
              onPress={() =>
                setDraft((current) => ({
                  ...current,
                  avatarSize: Math.min(
                    1,
                    Math.round((current.avatarSize + 0.1) * 10) / 10,
                  ),
                }))
              }
            >
              Larger
            </Button>
            <Button
              compact
              onPress={() =>
                setDraft((current) => ({ ...current, avatarSize: 0.5 }))
              }
            >
              Reset
            </Button>
          </View>
          <Text>Custom Icons</Text>
          <Text>Upload custom images to replace default icons.</Text>
          {ICON_SLOTS.map((slot) => (
            <View key={slot.id} style={{ paddingVertical: 4 }}>
              <Text>
                {slot.group} — {slot.label}
              </Text>
              <Button
                compact
                onPress={() => {
                  void ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ["images"],
                    quality: 1,
                  }).then((result) => {
                    const uri = result.canceled ? null : result.assets[0]?.uri;
                    if (!uri) return;
                    setDraft((current) => {
                      const next = replaceIcon(current, slot.id, uri);
                      if (
                        slot.id === "send" &&
                        changedIconSlots(current, next).includes("send")
                      ) {
                        publishSendGlyph(uri);
                      }
                      return next;
                    });
                  });
                }}
              >
                {draft.icons[slot.id] ? "Replace" : "Add"}
              </Button>
            </View>
          ))}
          <Text testID="composer-send-glyph">{composerSendGlyph()}</Text>
        </View>
      ) : null}
      {tab === "Preview" ? (
        <View testID="theme-preview">
          {preview.list.map((row) => (
            <Text key={row.title}>
              {row.title} {row.time}
            </Text>
          ))}
          {preview.exchange.map((line) => (
            <View
              key={line.text}
              style={{
                alignSelf: line.role === "user" ? "flex-end" : "flex-start",
                backgroundColor:
                  line.role === "user"
                    ? preview.colors.userBubble.hex
                    : preview.colors.assistantBubble.hex,
                borderRadius:
                  preview.bubbleStyle === "Rounded"
                    ? 18
                    : preview.bubbleStyle === "Pill"
                      ? 999
                      : preview.bubbleStyle === "Flat"
                        ? 2
                        : 12,
                padding: 10,
                marginTop: 8,
              }}
            >
              {preview.profileImages ? (
                <Text>{line.role === "user" ? "You" : "AI"}</Text>
              ) : (
                <Text>Icon</Text>
              )}
              <Text
                style={{
                  color:
                    line.role === "user"
                      ? preview.colors.userText.hex
                      : preview.colors.assistantText.hex,
                }}
              >
                {line.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {tab === "Save" ? (
        <View>
          <Text>
            {draft.name.trim() || "My Theme"} —{" "}
            {draft.description || "Description required"}
          </Text>
          <Button mode="contained" onPress={() => void save()}>
            Save
          </Button>
        </View>
      ) : null}
      {message ? <Text>{message}</Text> : null}
      <Button onPress={() => setCreating(false)}>Back to My Themes</Button>
    </View>
  );
}
