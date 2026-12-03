import { useId, useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, G, RadialGradient, Stop } from "react-native-svg";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { IconShapes } from "../Icon/Icon";
import { MAX_ICON_SCALE, STAMP_PAPER, svgId } from "../Icon/Icon.styles";
import {
  createStyles,
  type IconTileSize,
  type IconTileTone,
  RING_OPACITY,
  STAMP_GLYPH_SCALE,
  STAMP_GLYPH_STROKE,
  STAMP_RING,
  stampGlyphSize,
  TONE_INK,
} from "./IconTile.styles";

export interface IconTileProps {
  /** The glyph, one of the app's lucide shapes. */
  name: IconName;
  /** The area's tone: `apricot` for debt (never rose), `teal` for the mortgage. */
  tone: IconTileTone;
  /** Points square. Defaults to 40, web's W1 default. */
  size?: IconTileSize;
  testID?: string;
}

/**
 * The full stamp (spec 3.2, round four; web's W1 `IconTile`): a round paper seal lit from 40%
 * across and 30% down, a pressed ring in the area's ink, and the glyph in that ink. Rings at every
 * size (ruling 4). Always decorative: the heading or row beside it says what it is, so it is hidden
 * from screen readers. It grows with the phone's text size, up to `MAX_ICON_SCALE`, as `Icon` does.
 */
export function IconTile({ name, tone, size = 40, testID }: IconTileProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const paperId = svgId(useId(), "stamp-paper");
  const scale = Math.min(Math.max(useTextScale(), 1), MAX_ICON_SCALE);
  const side = Math.round(size * scale);
  const ink = theme.colors[TONE_INK[tone]];
  const glyph = stampGlyphSize(size) * scale * STAMP_GLYPH_SCALE;
  const inset = (side - glyph) / 2;
  const ringRadius = ((STAMP_RING.inner + STAMP_RING.outer) / 2) * side;
  return (
    <View
      testID={testID}
      style={[styles.seal, { width: side, height: side }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={side} height={side}>
        <Defs>
          <RadialGradient
            id={paperId}
            cx={STAMP_PAPER.cx}
            cy={STAMP_PAPER.cy}
            fx={STAMP_PAPER.cx}
            fy={STAMP_PAPER.cy}
            r={STAMP_PAPER.r}
          >
            <Stop offset={0} stopColor={theme.colors["material.stamp.highlight"]} />
            <Stop offset={STAMP_PAPER.sealStop} stopColor={theme.colors["material.stamp.paper"]} />
          </RadialGradient>
        </Defs>
        <Circle cx={side / 2} cy={side / 2} r={side / 2} fill={`url(#${paperId})`} />
        <Circle
          cx={side / 2}
          cy={side / 2}
          r={ringRadius}
          fill="none"
          stroke={ink}
          strokeOpacity={RING_OPACITY[theme.scheme]}
          strokeWidth={(STAMP_RING.outer - STAMP_RING.inner) * side}
        />
        <G
          transform={`translate(${inset} ${inset}) scale(${glyph / 24})`}
          fill="none"
          stroke={ink}
          strokeWidth={STAMP_GLYPH_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <IconShapes name={name} />
        </G>
      </Svg>
    </View>
  );
}
