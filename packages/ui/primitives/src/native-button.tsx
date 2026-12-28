import type { ComponentProps, ReactNode } from "react";
import { Pressable, View } from "react-native";
import {
  Button,
  IconButton,
  Chip,
  List,
  SegmentedButtons,
  Switch,
  useTheme,
  type MD3Theme,
} from "react-native-paper";
import { reportBlockedPress, unwiredPressMessage } from "./blocked-press";
import { contrastRatio, visibleEdgeColor } from "./contrast";
import { auditPress, tapAuditEnabled, withTapAudit } from "./tap-audit";
import { WebDisabled } from "./web-disabled";

type PaperTheme = MD3Theme;

const ignore = () => {};

/**
 * Props that draw a button as disabled while leaving it pressable, so a tap
 * on it can explain itself instead of being swallowed.
 */
function blockedProps(
  theme: PaperTheme,
  disabled: boolean,
  filled: boolean,
  tonal: boolean,
  explain: () => void,
) {
  if (!disabled) return {};
  return {
    disabled: false,
    // React Native Web does not read accessibilityState; say it in ARIA too.
    "aria-disabled": true,
    onPress: explain,
    onLongPress: ignore,
    onPressIn: ignore,
    onPressOut: ignore,
    textColor: theme.colors.onSurfaceDisabled,
    ...(filled || tonal ? { buttonColor: theme.colors.surfaceDisabled } : {}),
  };
}

/** A button that was given no action says so instead of doing nothing. */
function unwiredProps(disabled: boolean, onPress: unknown, label: string) {
  if (disabled || onPress) return {};
  return {
    onPress: () => reportBlockedPress(label, unwiredPressMessage(label)),
  };
}

/** When a walk is auditing taps, report this press to the detector. */
function auditProps<Handler>(
  disabled: boolean,
  label: string,
  kind: string,
  onPress: Handler,
): { onPress?: Handler } {
  if (disabled || !onPress || !tapAuditEnabled()) return {};
  return {
    onPress: withTapAudit(
      label,
      kind,
      onPress as unknown as (...args: unknown[]) => unknown,
    ) as unknown as Handler,
  };
}

export type NativeButtonProps = Omit<
  ComponentProps<typeof Button>,
  "children" | "accessibilityLabel"
> & {
  accessibilityLabel: string;
  children: ReactNode;
  /** "danger" draws a destructive action in the theme's error colour. */
  tone?: "danger";
  /** Shown when the button is tapped while disabled. */
  disabledReason?: string;
};

/**
 * Touch-friendly Paper button with a required VoiceOver/TalkBack label.
 *
 * A button always has a visible edge or fill: a missing `mode`, and
 * `mode="text"`, are drawn outlined, so nothing tappable reads as body text.
 */
export function NativeButton({
  accessibilityLabel,
  accessibilityState,
  children,
  tone,
  disabledReason,
  mode: requestedMode,
  ...props
}: NativeButtonProps) {
  const theme = useTheme();
  const mode =
    requestedMode === undefined || requestedMode === "text"
      ? "outlined"
      : requestedMode;
  const danger = tone === "danger";
  const disabled = props.disabled === true;
  const edge = disabled
    ? theme.colors.outlineVariant
    : danger
      ? theme.colors.error
      : visibleEdgeColor(
          [
            theme.colors.outline,
            theme.colors.onSurfaceVariant,
            theme.colors.primary,
            theme.colors.onSurface,
          ],
          [theme.colors.surface, theme.colors.background],
        );
  const filled = mode === "contained" || mode === "elevated";
  return (
    <Button
      accessibilityLabel={`${accessibilityLabel}${accessibilityState?.selected ? ", selected" : ""}`}
      accessibilityRole="button"
      {...(danger && !disabled
        ? filled
          ? {
              buttonColor: theme.colors.error,
              textColor: theme.colors.onError,
            }
          : { textColor: theme.colors.error }
        : {})}
      {...props}
      {...blockedProps(
        theme,
        disabled,
        filled,
        mode === "contained-tonal",
        () => reportBlockedPress(accessibilityLabel, disabledReason),
      )}
      {...unwiredProps(disabled, props.onPress, accessibilityLabel)}
      {...auditProps(disabled, accessibilityLabel, "button", props.onPress)}
      accessibilityState={
        disabled
          ? { ...accessibilityState, disabled: true }
          : accessibilityState
      }
      mode={mode}
      contentStyle={[{ minHeight: 46 }, props.contentStyle]}
      style={[
        theme.roundness > 0
          ? {
              borderRadius: 24,
              // A tonal fill can be close to the page colour; edge it too.
              borderWidth:
                mode === "outlined" || mode === "contained-tonal" ? 1 : 0,
              borderColor: edge,
            }
          : {
              borderRadius: 0,
              borderWidth: 2,
              borderTopColor: theme.dark ? "#68737f" : "#ffffff",
              borderLeftColor: theme.dark ? "#68737f" : "#ffffff",
              borderRightColor: "#5c6672",
              borderBottomColor: "#5c6672",
            },
        props.style,
      ]}
      labelStyle={[{ letterSpacing: 0, fontWeight: "600" }, props.labelStyle]}
    >
      {children}
    </Button>
  );
}

export type VisibleButtonProps = ComponentProps<typeof Button> & {
  tone?: "danger";
  /** Shown when the button is tapped while disabled. */
  disabledReason?: string;
};

/**
 * Drop-in for Paper's `Button` that can never be drawn as bare text: a missing
 * `mode`, and `mode="text"`, become outlined with an edge that is visible in
 * the current theme. Use it wherever Paper's `Button` was imported directly.
 */
export function VisibleButton({
  tone,
  disabledReason,
  mode: requestedMode,
  ...props
}: VisibleButtonProps) {
  const theme = useTheme();
  const mode =
    requestedMode === undefined || requestedMode === "text"
      ? "outlined"
      : requestedMode;
  const danger = tone === "danger" && props.disabled !== true;
  const filled = mode === "contained" || mode === "elevated";
  return (
    <Button
      accessibilityRole="button"
      {...(danger
        ? filled
          ? {
              buttonColor: theme.colors.error,
              textColor: theme.colors.onError,
            }
          : { textColor: theme.colors.error }
        : {})}
      {...props}
      {...blockedProps(
        theme,
        props.disabled === true,
        filled,
        mode === "contained-tonal",
        () =>
          reportBlockedPress(
            props.accessibilityLabel ??
              (typeof props.children === "string" ? props.children : ""),
            disabledReason,
          ),
      )}
      {...unwiredProps(
        props.disabled === true,
        props.onPress,
        props.accessibilityLabel ??
          (typeof props.children === "string" ? props.children : ""),
      )}
      {...auditProps(
        props.disabled === true,
        props.accessibilityLabel ??
          (typeof props.children === "string" ? props.children : ""),
        "button",
        props.onPress,
      )}
      {...(props.disabled === true
        ? {
            accessibilityState: { ...props.accessibilityState, disabled: true },
          }
        : {})}
      mode={mode}
      style={[
        mode === "outlined" || mode === "contained-tonal"
          ? {
              borderWidth: 1,
              borderColor:
                props.disabled === true
                  ? theme.colors.outlineVariant
                  : danger
                    ? theme.colors.error
                    : visibleEdgeColor(
                        [
                          theme.colors.outline,
                          theme.colors.onSurfaceVariant,
                          theme.colors.primary,
                          theme.colors.onSurface,
                        ],
                        [theme.colors.surface, theme.colors.background],
                      ),
            }
          : null,
        props.style,
      ]}
    />
  );
}

export type VisibleIconButtonProps = ComponentProps<typeof IconButton> & {
  /** Shown when the button is tapped while disabled. */
  disabledReason?: string;
};

/**
 * Drop-in for Paper's `IconButton` that always has a container: a missing
 * `mode` becomes outlined with an edge that is visible in the current theme.
 */
export function VisibleIconButton({
  mode,
  disabledReason,
  ...props
}: VisibleIconButtonProps) {
  const theme = useTheme();
  const drawn = mode ?? "outlined";
  return (
    <WebDisabled disabled={props.disabled === true}>
      <IconButton
        {...props}
        {...(props.disabled === true
          ? {
              disabled: false,
              "aria-disabled": true,
              // The pressable underneath rewrites aria-disabled from `disabled`,
              // so the browser walk reads this marker instead.
              dataSet: { blocked: "true" },
              iconColor: theme.colors.onSurfaceDisabled,
              // A filled button keeps no fill when disabled; the caller's
              // colour under a grey icon was unreadable.
              ...(drawn === "contained" || drawn === "contained-tonal"
                ? { containerColor: theme.colors.surfaceDisabled }
                : {}),
              accessibilityState: {
                ...props.accessibilityState,
                disabled: true,
              },
              onPress: () =>
                reportBlockedPress(
                  props.accessibilityLabel ?? "",
                  disabledReason,
                ),
              onLongPress: ignore,
            }
          : {})}
        {...auditProps(
          props.disabled === true,
          props.accessibilityLabel ?? "",
          "icon-button",
          props.onPress,
        )}
        mode={drawn}
        style={[
          drawn === "outlined"
            ? {
                borderColor:
                  props.disabled === true
                    ? theme.colors.outlineVariant
                    : visibleEdgeColor(
                        [
                          theme.colors.outline,
                          theme.colors.onSurfaceVariant,
                          theme.colors.primary,
                          theme.colors.onSurface,
                        ],
                        [theme.colors.surface, theme.colors.background],
                      ),
              }
            : null,
          props.style,
        ]}
      />
    </WebDisabled>
  );
}

export type VisibleListItemProps = ComponentProps<typeof List.Item>;

/**
 * Drop-in for Paper's `List.Item`. A row that can be pressed gets a visible
 * edge and, unless the caller supplies its own trailing content, a chevron,
 * so it cannot be mistaken for a heading with a description.
 */
export function VisibleListItem(props: VisibleListItemProps) {
  const theme = useTheme();
  if (!props.onPress) return <List.Item {...props} />;
  return (
    <List.Item
      accessibilityRole="button"
      right={(rightProps) => <List.Icon {...rightProps} icon="chevron-right" />}
      {...props}
      {...auditProps(
        props.disabled === true,
        props.accessibilityLabel ??
          (typeof props.title === "string" ? props.title : ""),
        "list-row",
        props.onPress,
      )}
      style={[
        {
          borderWidth: 1,
          borderRadius: theme.roundness > 0 ? 12 : 0,
          borderColor:
            props.disabled === true
              ? theme.colors.outlineVariant
              : visibleEdgeColor(
                  [
                    theme.colors.outline,
                    theme.colors.onSurfaceVariant,
                    theme.colors.primary,
                    theme.colors.onSurface,
                  ],
                  [theme.colors.surface, theme.colors.background],
                ),
        },
        props.style,
      ]}
    />
  );
}

export type VisibleSwitchProps = ComponentProps<typeof Switch> & {
  /** Shown when the switch is tapped while disabled. */
  disabledReason?: string;
};

/**
 * Drop-in for Paper's `Switch`. A disabled switch used to swallow the tap;
 * this one says why it cannot be changed.
 */
export function VisibleSwitch({
  disabledReason,
  ...props
}: VisibleSwitchProps) {
  const label =
    typeof props.accessibilityLabel === "string"
      ? props.accessibilityLabel
      : "";
  const theme = useTheme();
  // The off track is otherwise the system's faint grey, which disappears on a
  // dark or tinted page. Use the first theme colour that stands off the page.
  const offTrack =
    [
      theme.colors.surfaceVariant,
      theme.colors.outlineVariant,
      theme.colors.outline,
    ].find(
      (color) => (contrastRatio(color, theme.colors.background) ?? 0) >= 1.5,
    ) ?? theme.colors.outline;
  const track = { ios_backgroundColor: offTrack } as object;
  if (props.disabled !== true)
    return (
      <Switch
        {...track}
        {...props}
        {...(props.onValueChange && tapAuditEnabled()
          ? {
              onValueChange: withTapAudit(
                label,
                "switch",
                props.onValueChange,
              ) as NonNullable<typeof props.onValueChange>,
            }
          : {})}
      />
    );
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ disabled: true, checked: props.value === true }}
      aria-checked={props.value === true}
      // Read by React Native Web only: marks the wrapper disabled for the
      // browser while it stays pressable.
      {...({ accessibilityDisabled: true } as object)}
      onPress={() => reportBlockedPress(label, disabledReason)}
      style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
    >
      <View pointerEvents="none">
        <Switch {...track} {...props} />
      </View>
    </Pressable>
  );
}

export type VisibleSegmentedButtonsProps<T extends string = string> =
  Parameters<typeof SegmentedButtons<T>>[0];

/**
 * Drop-in for Paper's `SegmentedButtons`, so a walk can audit its presses.
 * Choosing the option that is already chosen is not audited: nothing should
 * happen.
 */
export function VisibleSegmentedButtons<T extends string = string>(
  props: VisibleSegmentedButtonsProps<T>,
) {
  if (!tapAuditEnabled()) return <SegmentedButtons<T> {...props} />;
  const change = props.onValueChange as (value: unknown) => void;
  const audited = {
    ...props,
    onValueChange: (value: unknown) => {
      if (Array.isArray(value) || value !== (props.value as unknown)) {
        const option = props.buttons.find((button) => button.value === value);
        auditPress(
          option?.accessibilityLabel ?? option?.label ?? String(value),
          "segmented",
        );
      }
      change(value);
    },
  } as VisibleSegmentedButtonsProps<T>;
  return <SegmentedButtons<T> {...audited} />;
}

export type VisibleChipProps = ComponentProps<typeof Chip>;

/** Drop-in for Paper's `Chip`, so a walk can audit its presses. */
export function VisibleChip(props: VisibleChipProps) {
  const label =
    props.accessibilityLabel ??
    (typeof props.children === "string" ? props.children : "");
  return (
    <Chip
      {...props}
      {...(props.selected === true
        ? {}
        : auditProps(props.disabled === true, label, "chip", props.onPress))}
    />
  );
}

export type VisibleListAccordionProps = ComponentProps<typeof List.Accordion>;

/** Drop-in for Paper's `List.Accordion` with an edge around its header. */
export function VisibleListAccordion(props: VisibleListAccordionProps) {
  const theme = useTheme();
  return (
    <List.Accordion
      {...props}
      style={[
        {
          borderWidth: 1,
          borderRadius: theme.roundness > 0 ? 12 : 0,
          borderColor: visibleEdgeColor(
            [
              theme.colors.outline,
              theme.colors.onSurfaceVariant,
              theme.colors.primary,
              theme.colors.onSurface,
            ],
            [theme.colors.surface, theme.colors.background],
          ),
        },
        props.style,
      ]}
    />
  );
}
