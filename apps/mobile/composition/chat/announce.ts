import { AccessibilityInfo } from "react-native";

/** Speaks a short status to screen reader users. */
export const announce = (text: string) =>
  AccessibilityInfo.announceForAccessibility(text);
