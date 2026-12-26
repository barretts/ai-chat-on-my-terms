import type { ReactNode } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { NativeButton } from "@locallab/ui-native-primitives";

/**
 * A link to another page, drawn as a button. Replaces bare `<Link>` text,
 * which read as body copy. Still announced as a link.
 */
export function LinkButton(props: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={{ padding: 8, alignItems: "flex-start" }}>
      <NativeButton
        accessibilityRole="link"
        accessibilityLabel={props.label}
        onPress={() => router.navigate(props.href as Href)}
      >
        {props.children}
      </NativeButton>
    </View>
  );
}
