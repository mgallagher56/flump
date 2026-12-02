import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { ICON_SHAPES, type IconShape } from "../../navigation/iconShapes";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import {
  createStyles,
  ICON_SIZES,
  type IconColor,
  type IconSize,
  type IconStamp,
  MAX_ICON_SCALE,
} from "./Icon.styles";

export interface IconProps {
  name: IconName;
  /**
   * Defaults to `md` (24 points), web's `Icon` default. A number of points is for a glyph inside
   * another component's frame (`IconTile`).
   */
  size?: IconSize | number;
  /** Defaults to `secondary`. */
  color?: IconColor;
  /**
   * The redesign's stamp (web's W1 API). Defaults to `none`. Today it draws nothing; a direction
   * glyph never stamps (`stampFor`).
   */
  stamp?: IconStamp;
  testID?: string;
}

function Shape({ shape }: { shape: IconShape }) {
  switch (shape[0]) {
    case "path":
      return <Path d={shape[1].d} />;
    case "circle":
      return <Circle {...shape[1]} />;
    case "rect":
      return <Rect {...shape[1]} />;
    case "line":
      return <Line {...shape[1]} />;
  }
}

/**
 * One of the lucide icons web's navigation uses, in a theme colour. Always decorative: the control
 * or row it sits in carries the name, so the icon is hidden from screen readers. It grows with the
 * phone's text size, up to twice its size, so it stays in step with the label beside it.
 */
export function Icon({
  name,
  size = "md",
  color = "secondary",
  // Accepted for the redesign and not drawn yet; `stampFor` holds its rule for when it is.
  stamp: _stamp = "none",
  testID,
}: IconProps) {
  const theme = useTheme();
  const { stroke } = useMemo(() => createStyles(theme), [theme]);
  const points = typeof size === "number" ? size : ICON_SIZES[size];
  const side = Math.round(points * Math.min(Math.max(useTextScale(), 1), MAX_ICON_SCALE));
  return (
    <View
      testID={testID}
      style={{ width: side, height: side }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width={side}
        height={side}
        viewBox="0 0 24 24"
        fill="none"
        stroke={stroke[color]}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {ICON_SHAPES[name].map((shape, i) => (
          // The shapes are fixed data, so their order is their identity.
          <Shape key={i} shape={shape} />
        ))}
      </Svg>
    </View>
  );
}
