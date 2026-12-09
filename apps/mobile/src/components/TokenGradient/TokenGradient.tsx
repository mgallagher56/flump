import type { NativeGradient } from "@flump/tokens/native";
import { useId, useMemo } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { svgId } from "../Icon/Icon.styles";
import { createStyles, linearPoints, stopPaint } from "./TokenGradient.styles";
import type { TokenGradientName } from "./TokenGradient.styles";

export interface GradientDefProps {
  /** The id a fill refers to as `url(#id)`. */
  id: string;
  gradient: NativeGradient;
}

/**
 * A generated material gradient (`theme.gradients`) as a react-native-svg gradient, for the `Defs`
 * of an `Svg` that already draws a shape (the small stamp's disc). Its stops are the token's own,
 * an rgba stop's alpha given as the stop's opacity (`stopPaint`).
 */
export function GradientDef({ id, gradient }: GradientDefProps) {
  const stops = gradient.stops.map((stop) => (
    <Stop key={stop.offset} offset={stop.offset} {...stopPaint(stop.color)} />
  ));
  if (gradient.type === "radial") {
    return (
      <RadialGradient
        id={id}
        cx={gradient.cx}
        cy={gradient.cy}
        fx={gradient.cx}
        fy={gradient.cy}
        r={gradient.r}
      >
        {stops}
      </RadialGradient>
    );
  }
  return (
    <LinearGradient id={id} {...linearPoints(gradient.angle)}>
      {stops}
    </LinearGradient>
  );
}

export interface TokenGradientProps {
  /** The material gradient: `buttonPrimary`, `stampDisc` or `tabCurrent`. */
  name: TokenGradientName;
  /** The parent's inner corner radius, so the layer keeps to its corners. Defaults to 0. */
  borderRadius?: number;
  testID?: string;
}

/**
 * A material gradient laid over its parent's face, under its content (web's `background-image`
 * from a `gradients` token): the lit face of the primary button and the current tab. It fills the
 * parent and clips itself to `borderRadius`, so the parent keeps its shadow. Decoration only: it
 * takes no touches and is hidden from screen readers. Place it first among the parent's children.
 */
export function TokenGradient({ name, borderRadius = 0, testID }: TokenGradientProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const id = svgId(useId(), `gradient-${name}`);
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.layer, { borderRadius }]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <GradientDef id={id} gradient={theme.gradients[name]} />
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
