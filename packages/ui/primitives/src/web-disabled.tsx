import type { ReactNode } from "react";
import { Platform, View } from "react-native";

/**
 * Tells the browser a control is disabled without making it untappable.
 *
 * A disabled control here stays pressable so a tap can say why. React Native
 * Web's pressable then reports it as enabled, which misleads assistive tech
 * and tests. ARIA lets a container carry `aria-disabled` for what is inside
 * it, so on the web the control sits in a wrapper that takes no part in
 * layout (`display: contents`) and carries the state. Native is untouched.
 */
export function WebDisabled(props: { disabled: boolean; children: ReactNode }) {
  if (Platform.OS !== "web") return <>{props.children}</>;
  return (
    <View
      {...(props.disabled ? { "aria-disabled": true } : {})}
      style={{ display: "contents" } as never}
    >
      {props.children}
    </View>
  );
}
