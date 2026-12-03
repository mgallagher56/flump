import { createContext, useContext, useId, useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, G, Line, Path, Rect } from "react-native-svg";
import { ICON_SHAPES } from "../../navigation/iconShapes";
import type { IconShape } from "../../navigation/iconShapes";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { GradientDef } from "../TokenGradient";
import {
  createStyles,
  ICON_SIZES,
  ICON_STROKE,
  MAX_ICON_SCALE,
  SMALL_STAMP_PAD,
  stampFor,
  svgId,
} from "./Icon.styles";
import type { IconColor, IconSize, IconStamp } from "./Icon.styles";

export interface IconProps {
  name: IconName;
  /**
   * Defaults to `md` (24 points), web's `Icon` default. A number of points is for a glyph inside
   * another component's frame.
   */
  size?: IconSize | number;
  /** Defaults to `secondary`. */
  color?: IconColor;
  /**
   * The redesign's small stamp (spec 3.4; web's W1 API): the glyph on a paper disc. Defaults to
   * `none`. A direction glyph never stamps (`stampFor`), nor does a glyph inside `PlainIcons`.
   */
  stamp?: IconStamp;
  testID?: string;
}

const PlainIconsContext = createContext(false);

/**
 * Glyphs inside stay plain whatever stamp they ask for: a filled primary button's glyph has no
 * paper (spec 3.5). `Button` wraps its primary variant in it.
 */
export function PlainIcons({ children }: { children: ReactNode }) {
  return <PlainIconsContext.Provider value={true}>{children}</PlainIconsContext.Provider>;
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

/** The named glyph's shapes on lucide's 24 grid, for an `Svg` or `G` that sets the stroke. */
export function IconShapes({ name }: { name: IconName }) {
  return ICON_SHAPES[name].map((shape, i) => (
    // The shapes are fixed data, so their order is their identity.
    <Shape key={i} shape={shape} />
  ));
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
  stamp = "none",
  testID,
}: IconProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plain = useContext(PlainIconsContext);
  const gradientId = svgId(useId(), "stamp-disc");
  const points = typeof size === "number" ? size : ICON_SIZES[size];
  const side = Math.round(points * Math.min(Math.max(useTextScale(), 1), MAX_ICON_SCALE));
  const hidden = {
    accessibilityElementsHidden: true,
    importantForAccessibility: "no-hide-descendants",
  } as const;

  if (plain || stampFor(name, stamp) === "none") {
    return (
      <View testID={testID} style={{ width: side, height: side }} {...hidden}>
        <Svg
          width={side}
          height={side}
          viewBox="0 0 24 24"
          fill="none"
          stroke={styles.stroke[color]}
          strokeWidth={ICON_STROKE.plain}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <IconShapes name={name} />
        </Svg>
      </View>
    );
  }

  const pad = side * SMALL_STAMP_PAD;
  const disc = side + 2 * pad;
  return (
    <View
      testID={testID}
      style={{
        width: disc,
        height: disc,
        margin: -pad,
        borderRadius: theme.radii.full,
        boxShadow: styles.smallStampShadow,
      }}
      {...hidden}
    >
      <Svg width={disc} height={disc}>
        <Defs>
          <GradientDef id={gradientId} gradient={styles.paper} />
        </Defs>
        <Circle cx={disc / 2} cy={disc / 2} r={disc / 2} fill={`url(#${gradientId})`} />
        <G
          transform={`translate(${pad} ${pad}) scale(${side / 24})`}
          fill="none"
          stroke={styles.stroke[color]}
          strokeWidth={ICON_STROKE.stamped}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <IconShapes name={name} />
        </G>
      </Svg>
    </View>
  );
}
