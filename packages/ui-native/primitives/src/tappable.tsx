import { forwardRef, type ComponentRef } from "react";
import {
  Pressable,
  StyleSheet,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { reportBlockedPress, unwiredPressMessage } from "./blocked-press";
import { contrastRatio, visibleEdgeColor } from "./contrast";
import { tapAuditEnabled, withTapAudit } from "./tap-audit";
import { WebDisabled } from "./web-disabled";

export type TappableProps = PressableProps & {
  /**
   * Opt out of the drawn edge. Only for a control whose children already draw
   * an unmistakable button, or a scrim. Press and disabled feedback remain.
   */
  bare?: boolean;
  /** Shown when the control is tapped while disabled. */
  disabledReason?: string;
};

function resolve(
  style: PressableProps["style"],
  state: PressableStateCallbackType,
): ViewStyle {
  const value = typeof style === "function" ? style(state) : style;
  return (StyleSheet.flatten(value as StyleProp<ViewStyle>) ?? {}) as ViewStyle;
}

/**
 * `Pressable` that always looks and feels tappable, in every theme:
 *
 * - it has an edge that reaches 3:1 contrast with the page (one is drawn when
 *   the caller's style has none, and a too-faint one is strengthened);
 * - it dims while pressed, so every tap is acknowledged;
 * - it is visibly fainter when disabled;
 * - selected or checked state is drawn with a heavier primary edge when the
 *   caller's style does not already show it;
 * - VoiceOver hears a button unless another role is given.
 */
/**
 * React Native Web does not turn `accessibilityState` into ARIA attributes,
 * so a selected tab or a checked option was announced as a plain button in
 * the browser. Pass the same state as `aria-*` props, which both platforms read.
 */
function webState(state: PressableProps["accessibilityState"]) {
  if (!state) return {};
  return {
    ...(state.selected === undefined
      ? {}
      : { "aria-selected": state.selected }),
    ...(state.checked === undefined || state.checked === "mixed"
      ? {}
      : { "aria-checked": state.checked }),
    ...(state.expanded === undefined
      ? {}
      : { "aria-expanded": state.expanded }),
  };
}

export const Tappable = forwardRef<
  ComponentRef<typeof Pressable>,
  TappableProps
>(function Tappable(
  { bare, disabledReason, style, accessibilityRole, ...props },
  ref,
) {
  const theme = useTheme();
  const backdrops = [theme.colors.surface, theme.colors.background];
  const edge = visibleEdgeColor(
    [
      theme.colors.outline,
      theme.colors.onSurfaceVariant,
      theme.colors.primary,
      theme.colors.onSurface,
    ],
    backdrops,
  );
  const disabled = props.disabled === true;
  const state = props.accessibilityState;
  const chosen = state?.selected === true || state?.checked === true;

  return (
    <WebDisabled disabled={disabled}>
      <Pressable
        ref={ref}
        accessibilityRole={accessibilityRole ?? "button"}
        {...props}
        {...webState(state)}
        {...(bare ? { dataSet: { bare: "true" } } : {})}
        {...(disabled
          ? {
              disabled: false,
              // Pressable rewrites aria-disabled from `disabled`; the browser
              // walk reads this marker instead.
              dataSet: { blocked: "true", ...(bare ? { bare: "true" } : {}) },
              accessibilityState: { ...state, disabled: true },
              onPress: () =>
                reportBlockedPress(
                  typeof props.accessibilityLabel === "string"
                    ? props.accessibilityLabel
                    : "",
                  disabledReason,
                ),
              onLongPress: null,
              onPressIn: null,
              onPressOut: null,
            }
          : !props.onPress &&
              !props.onLongPress &&
              !props.onPressIn &&
              !props.onPressOut
            ? {
                onPress: () => {
                  const label =
                    typeof props.accessibilityLabel === "string"
                      ? props.accessibilityLabel
                      : "";
                  reportBlockedPress(label, unwiredPressMessage(label));
                },
              }
            : {})}
        {...(!disabled && !chosen && props.onPress && tapAuditEnabled()
          ? {
              onPress: withTapAudit(
                typeof props.accessibilityLabel === "string"
                  ? props.accessibilityLabel
                  : "",
                "tappable",
                props.onPress,
              ) as NonNullable<typeof props.onPress>,
            }
          : {})}
        style={(pressState) => {
          const own = resolve(style, pressState);
          const feedback: ViewStyle = {};
          if (pressState.pressed) feedback.opacity = disabled ? 0.3 : 0.55;
          else if (disabled) {
            // Unmistakably different from an enabled control of the same shape.
            feedback.opacity = Math.min(
              typeof own.opacity === "number" ? own.opacity : 1,
              0.5,
            );
            feedback.borderStyle = "dashed";
          }
          if (bare) return [own, feedback];

          const ownWidth =
            typeof own.borderWidth === "number" ? own.borderWidth : 0;
          const ownColor =
            typeof own.borderColor === "string" ? own.borderColor : null;
          const faint =
            ownWidth > 0 &&
            (ownColor === null ||
              Math.min(
                ...backdrops.map(
                  (backdrop) => contrastRatio(ownColor, backdrop) ?? 0,
                ),
              ) < 3);
          const chrome: ViewStyle = {};
          const fix: ViewStyle = {};
          if (ownWidth === 0) {
            chrome.borderWidth = chosen ? 2 : 1;
            chrome.borderColor = chosen ? theme.colors.primary : edge;
            if (own.borderRadius === undefined)
              chrome.borderRadius = theme.roundness > 0 ? 10 : 0;
            const sized =
              own.width !== undefined ||
              own.height !== undefined ||
              own.aspectRatio !== undefined;
            // A drawn edge needs room inside it. Each axis the caller left
            // unpadded gets a default, so text never touches the border.
            const paddedAcross =
              own.padding !== undefined ||
              own.paddingHorizontal !== undefined ||
              own.paddingLeft !== undefined ||
              own.paddingRight !== undefined ||
              own.paddingStart !== undefined ||
              own.paddingEnd !== undefined;
            const paddedDown =
              own.padding !== undefined ||
              own.paddingVertical !== undefined ||
              own.paddingTop !== undefined ||
              own.paddingBottom !== undefined;
            if (!sized && !paddedAcross) chrome.paddingHorizontal = 12;
            if (!sized && !paddedDown) chrome.paddingVertical = 8;
            if (!sized && own.minHeight === undefined) {
              chrome.minHeight = 44;
              if (own.justifyContent === undefined)
                chrome.justifyContent = "center";
            }
          } else if (faint) {
            fix.borderColor = edge;
          }
          return [chrome, own, fix, feedback];
        }}
      />
    </WebDisabled>
  );
});
