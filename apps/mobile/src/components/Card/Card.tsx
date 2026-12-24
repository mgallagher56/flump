import type { ColorKey } from "@flump/tokens/native";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent, StyleProp, ViewProps, ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { GrainLayer } from "../GrainLayer/GrainLayer";
import { createStyles, defaultGrain, PADDING_STYLE, TALLEST_SHADOWED } from "./Card.styles";
import type {
  CardElevation,
  CardGrain,
  CardPadding,
  CardSurface,
  CardVariant,
} from "./Card.styles";

export interface CardProps extends Omit<ViewProps, "style"> {
  children: ReactNode;
  /** Defaults to `default`. */
  surface?: CardSurface;
  /** Defaults to `resting`: the kind's shadow. `none` drops it. */
  elevation?: CardElevation;
  /** Defaults to `md`. */
  padding?: CardPadding;
  /**
   * The redesign's card kind (spec 2.1; web's W1 API). Defaults to `figure`, the figure and control
   * card; `glass` for a section card holding neither. Only the default surface takes the kind's fill.
   */
  variant?: CardVariant;
  /** The paper grain. Defaults to `standard` on the default surface and `none` on the quiet ones. */
  grain?: CardGrain;
  /** With `padding="none"`: the rows fill a card that a grid stretches to its tallest neighbour. */
  fillRows?: boolean;
  edge?: ColorKey;
  /** Layout only (margins, flex). Colours, radius and padding come from the props. */
  style?: StyleProp<ViewStyle>;
}

/**
 * A bordered block with the web Card's surface, elevation and padding names, drawn as the
 * redesign's card (spec 2.1): 20 point corners, the kind's fill and shadow, and the grain clipped
 * to the corners under the children.
 */
export function Card({
  children,
  surface = "default",
  elevation = "resting",
  padding = "md",
  variant = "figure",
  grain = defaultGrain(surface),
  fillRows = false,
  edge,
  style,
  testID,
  onLayout,
  ...props
}: CardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Changes only as a card crosses the limit, so an ordinary card never draws twice.
  const [tooTall, setTooTall] = useState(false);
  const shadow = variant === "glass" ? styles.glassShadow : styles.figureShadow;
  return (
    <View
      {...props}
      testID={testID}
      onLayout={(event: LayoutChangeEvent) => {
        setTooTall(event.nativeEvent.layout.height > TALLEST_SHADOWED);
        onLayout?.(event);
      }}
      style={[
        styles.base,
        surface === "default" ? styles[variant] : styles[surface],
        elevation === "resting" && !tooTall ? shadow : null,
        styles[PADDING_STYLE[padding]],
        styles.gap,
        style,
      ]}
    >
      {grain === "none" && !edge ? null : (
        <View
          testID={testID ? `${testID}-grain-clip` : undefined}
          style={styles.grainClip}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {grain === "none" ? null : (
            <GrainLayer strength={grain} testID={testID ? `${testID}-grain` : undefined} />
          )}
          {edge ? (
            <View
              style={[styles.edge, { backgroundColor: theme.colors[edge] }]}
              testID={testID ? `${testID}-edge` : undefined}
            />
          ) : null}
        </View>
      )}
      {padding === "none" ? (
        // A card with no padding holds edge-to-edge rows (lists of tools, accounts, records): their
        // pressed shade is clipped to the card's corners here, so the first and last rows keep the
        // rounding. The card itself stays unclipped and keeps its shadow.
        <View
          testID={testID ? `${testID}-rows-clip` : undefined}
          style={[styles.rowsClip, fillRows ? styles.rowsFill : null]}
        >
          {children}
        </View>
      ) : (
        children
      )}
    </View>
  );
}
