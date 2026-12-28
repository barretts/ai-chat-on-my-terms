import type { ComponentProps, ReactNode } from "react";
import { Surface, useTheme } from "react-native-paper";
import { containerEdgeColor } from "./contrast";

export type NativeSurfaceProps = Omit<
  ComponentProps<typeof Surface>,
  "accessibilityLabel"
> & {
  accessibilityLabel: string;
  children: ReactNode;
};

/** Paper surface exposed as a labelled native region. */
export function NativeSurface({
  accessibilityLabel,
  children,
  ...props
}: NativeSurfaceProps) {
  const theme = useTheme();
  return (
    <Surface
      accessible={theme.roundness === 0}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="summary"
      {...props}
      elevation={0}
      style={[
        theme.roundness === 0 ? props.style : undefined,
        theme.roundness > 0
          ? {
              borderRadius: 20,
              borderWidth: 1,
              borderColor: containerEdgeColor(theme.colors),
              backgroundColor: theme.colors.surface,
            }
          : {
              borderRadius: 0,
              borderWidth: 2,
              borderTopColor: theme.dark ? "#68737f" : "#ffffff",
              borderLeftColor: theme.dark ? "#68737f" : "#ffffff",
              borderRightColor: "#7b848d",
              borderBottomColor: "#7b848d",
            },
        theme.roundness > 0 ? props.style : undefined,
      ]}
    >
      {children}
    </Surface>
  );
}
