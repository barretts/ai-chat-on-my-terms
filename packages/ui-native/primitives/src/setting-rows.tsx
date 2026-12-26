import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import {
  VisibleButton,
  VisibleIconButton,
  VisibleSwitch,
} from "./native-button";

/**
 * The rows a settings screen is built from. They carry the spacing, text
 * sizes and 44pt targets, so a screen states what a setting is and never
 * lays a row out by hand:
 *
 * - `SettingRow`: label and hint on the left, one control on the right;
 * - `SettingSwitchRow`, `SettingStepperRow`: the two common right-hand controls;
 * - `SettingGroup`: label and hint above a full-width control;
 * - `SettingChoiceRow`: a group whose control is a short list of choices;
 * - `SettingStack`: the vertical rhythm between rows.
 */

/** Space between one setting and the next. */
export const SETTING_GAP = 18;

function useRowStyles() {
  const theme = useTheme();
  return {
    label: [styles.label, { color: theme.colors.onSurface }],
    hint: [styles.hint, { color: theme.colors.onSurfaceVariant }],
    value: [styles.value, { color: theme.colors.onSurface }],
  };
}

function Copy(props: {
  label: string;
  hint?: string | undefined;
  /** Take the width left over beside a control. */
  fill?: boolean;
}) {
  const text = useRowStyles();
  return (
    <View style={props.fill ? styles.copy : styles.copyStacked}>
      <Text style={text.label}>{props.label}</Text>
      {props.hint ? <Text style={text.hint}>{props.hint}</Text> : null}
    </View>
  );
}

/** Lays settings out one under another with the standard gap. */
export function SettingStack(props: { children: ReactNode; testID?: string }) {
  return (
    <View style={styles.stack} testID={props.testID}>
      {props.children}
    </View>
  );
}

export interface SettingRowProps {
  label: string;
  hint?: string;
  /** The control on the right: a switch, a button, a stepper. */
  children?: ReactNode;
  testID?: string;
}

/** Label and hint on the left, a control on the right. */
export function SettingRow(props: SettingRowProps) {
  return (
    <View style={styles.row} testID={props.testID}>
      <Copy fill label={props.label} hint={props.hint} />
      {props.children ? (
        <View style={styles.trailing}>{props.children}</View>
      ) : null}
    </View>
  );
}

/** Label and hint above a control that needs the full width. */
export function SettingGroup(props: SettingRowProps) {
  return (
    <View style={styles.group} testID={props.testID}>
      <Copy label={props.label} hint={props.hint} />
      {props.children}
    </View>
  );
}

export function SettingSwitchRow(props: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  disabledReason?: string;
  testID?: string;
}) {
  return (
    <SettingRow
      label={props.label}
      {...(props.hint ? { hint: props.hint } : {})}
      {...(props.testID ? { testID: props.testID } : {})}
    >
      <VisibleSwitch
        value={props.value}
        onValueChange={props.onValueChange}
        accessibilityLabel={props.label}
        {...(props.disabled ? { disabled: true } : {})}
        {...(props.disabledReason
          ? { disabledReason: props.disabledReason }
          : {})}
      />
    </SettingRow>
  );
}

/** Minus, the current value, plus: each button a full-size target. */
export function SettingStepperRow(props: {
  label: string;
  hint?: string;
  /** The current value as it should be read, for example "15%". */
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  testID?: string;
}) {
  const text = useRowStyles();
  return (
    <SettingRow
      label={props.label}
      {...(props.hint ? { hint: props.hint } : {})}
      {...(props.testID ? { testID: props.testID } : {})}
    >
      <VisibleIconButton
        icon="minus"
        mode="outlined"
        size={20}
        accessibilityLabel={`Decrease ${props.label}`}
        onPress={props.onMinus}
        style={styles.stepButton}
      />
      <Text
        accessibilityLabel={`${props.label} ${props.value}`}
        style={text.value}
      >
        {props.value}
      </Text>
      <VisibleIconButton
        icon="plus"
        mode="outlined"
        size={20}
        accessibilityLabel={`Increase ${props.label}`}
        onPress={props.onPlus}
        style={styles.stepButton}
      />
    </SettingRow>
  );
}

/** A setting with its few choices listed under it, the current one filled in. */
export function SettingChoiceRow<T extends string>(props: {
  label: string;
  hint?: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  testID?: string;
}) {
  return (
    <SettingGroup
      label={props.label}
      {...(props.hint ? { hint: props.hint } : {})}
      {...(props.testID ? { testID: props.testID } : {})}
    >
      <View style={styles.choices}>
        {props.options.map((option) => (
          <VisibleButton
            key={option.value}
            compact
            mode={option.value === props.value ? "contained-tonal" : "outlined"}
            accessibilityLabel={`${props.label}: ${option.label}`}
            accessibilityState={{ selected: option.value === props.value }}
            onPress={() => props.onChange(option.value)}
          >
            {option.label}
          </VisibleButton>
        ))}
      </View>
    </SettingGroup>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SETTING_GAP },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    gap: 12,
  },
  group: { gap: 8 },
  copy: { flex: 1, gap: 2 },
  copyStacked: { gap: 2 },
  trailing: { flexDirection: "row", alignItems: "center", gap: 4 },
  label: { fontSize: 16, lineHeight: 22 },
  hint: { fontSize: 14, lineHeight: 20 },
  value: { minWidth: 44, textAlign: "center", fontSize: 16 },
  stepButton: { width: 44, height: 44, margin: 0 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
