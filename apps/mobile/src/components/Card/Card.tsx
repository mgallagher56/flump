import { type ReactNode, useMemo } from "react";
import { type StyleProp, View, type ViewProps, type ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import {
  type CardElevation,
  type CardGrain,
  type CardPadding,
  type CardSurface,
  type CardVariant,
  createStyles,
  PADDING_STYLE,
} from "./Card.styles";

export interface CardProps extends Omit<ViewProps, "style"> {
  children: ReactNode;
  /** Defaults to `default`. */
  surface?: CardSurface;
  /** Defaults to `resting`. */
  elevation?: CardElevation;
  /** Defaults to `md`. */
  padding?: CardPadding;
  /**
   * The redesign's card kind (web's W1 API). Today both kinds draw as the surface above: the
   * restyle maps them to its tokens without changing a screen.
   */
  variant?: CardVariant;
  /** The redesign's grain. Accepted and recorded; nothing is drawn until its tokens land. */
  grain?: CardGrain;
  /** Layout only (margins, flex). Colours, radius and padding come from the props. */
  style?: StyleProp<ViewStyle>;
}

/** A bordered block on the card surface, with the web Card's surface, elevation and padding names. */
export function Card({
  children,
  surface = "default",
  elevation = "resting",
  padding = "md",
  // Taken out of the props so they never reach the View. Drawn by the redesign, not yet.
  variant: _variant,
  grain: _grain = "none",
  style,
  ...props
}: CardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View
      {...props}
      style={[
        styles.base,
        styles[surface],
        styles[elevation],
        styles[PADDING_STYLE[padding]],
        styles.gap,
        style,
      ]}
    >
      {children}
    </View>
  );
}
