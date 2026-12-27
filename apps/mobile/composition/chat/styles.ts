import { StyleSheet } from "react-native";
import type { MD3Theme } from "react-native-paper";
import { containerEdgeColor } from "@locallab/ui-native-primitives";

/** Styles shared by the chat screen and the pieces split out of it. */
export function createStyles(colors: MD3Theme["colors"], dark = false) {
  const bevelLight = dark ? "#68737f" : "#ffffff";
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      padding: 24,
    },
    header: {
      paddingTop: 8,
      paddingHorizontal: 16,
      paddingBottom: 8,
      gap: 6,
      borderBottomWidth: 2,
      borderBottomColor: colors.outlineVariant,
    },
    modes: { flexDirection: "row", gap: 8 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    title: { flex: 1 },
    headerDetails: { gap: 6 },
    headerBar: {
      gap: 6,
      padding: 10,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.secondaryContainer,
    },
    headerBarActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    headerButton: {
      minHeight: 44,
      minWidth: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingHorizontal: 10,
      borderWidth: 2,
      borderTopColor: bevelLight,
      borderLeftColor: bevelLight,
      borderRightColor: "#5c6672",
      borderBottomColor: "#5c6672",
      backgroundColor: colors.surface,
    },
    headerButtonSelected: {
      backgroundColor: colors.secondaryContainer,
      borderTopColor: "#5c6672",
      borderLeftColor: "#5c6672",
      borderRightColor: bevelLight,
      borderBottomColor: bevelLight,
    },
    headerButtonGlyph: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.onSurface,
    },
    headerButtonText: { fontWeight: "700", color: colors.onSurface },
    mode: {
      borderRadius: 0,
      borderWidth: 1,
      borderColor: colors.outline,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    modeSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    modeSelectedText: { color: colors.onPrimary, fontWeight: "600" },
    link: {
      color: colors.primary,
      fontWeight: "600",
      fontSize: 12,
      lineHeight: 18,
      minHeight: 44,
      paddingVertical: 12,
      paddingHorizontal: 7,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: containerEdgeColor(colors),
    },
    setup: { flex: 1 },
    recovery: { gap: 4 },
    error: { color: colors.error, paddingHorizontal: 16, paddingVertical: 6 },
  });
}
