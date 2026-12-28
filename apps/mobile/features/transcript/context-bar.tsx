import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import { contextMeter } from "@locallab/chat/context";
import { Tappable } from "@locallab/ui-native-primitives";

export function ContextBar(props: {
  used: number;
  budget: number;
  onCompact: () => void;
}) {
  const meter = contextMeter(props.used, props.budget);
  const quiet = meter.compact === "quiet";
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={`Context: ${meter.countLabel}, ${meter.percentLabel}${meter.hot ? ", over full" : ""}`}
      style={styles.bar}
    >
      <Text>Context: {meter.countLabel}</Text>
      <Text>{meter.percentLabel}</Text>
      <View
        style={[styles.track, { backgroundColor: theme.colors.outlineVariant }]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${Math.min(meter.percent, 100)}%`,
              backgroundColor: meter.hot ? "#C43B6E" : "#7E57C2",
            },
          ]}
        />
      </View>
      <Tappable
        accessibilityRole="button"
        accessibilityLabel="Compact"
        accessibilityState={{ disabled: quiet }}
        disabled={quiet}
        disabledReason="There is nothing to compact yet. Compact frees space once the context is fuller."
        onPress={props.onCompact}
        hitSlop={compactSlop}
        style={{ opacity: quiet ? 0.35 : 1 }}
      >
        <Text>Compact</Text>
      </Tappable>
    </View>
  );
}

/** The one-line Compact label reaches a 44pt touch height without growing. */
const compactSlop = { top: 10, bottom: 10, left: 8, right: 8 };

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  fill: { height: 6 },
});
