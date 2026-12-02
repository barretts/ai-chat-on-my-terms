import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { contextMeter } from "@locallab/context";

export function ContextBar(props: {
  used: number;
  budget: number;
  onCompact: () => void;
}) {
  const meter = contextMeter(props.used, props.budget);
  const quiet = meter.compact === "quiet";
  return (
    <View
      accessibilityLabel={`Context: ${meter.countLabel}, ${meter.percentLabel}${meter.hot ? ", over full" : ""}`}
      style={styles.bar}
    >
      <Text>Context: {meter.countLabel}</Text>
      <Text>{meter.percentLabel}</Text>
      <View style={styles.track}>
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Compact"
        accessibilityState={{ disabled: quiet }}
        disabled={quiet}
        onPress={props.onCompact}
        style={{ opacity: quiet ? 0.35 : 1 }}
      >
        <Text>Compact</Text>
      </Pressable>
    </View>
  );
}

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
    backgroundColor: "#E6E0EC",
    overflow: "hidden",
  },
  fill: { height: 6 },
});
