import { useId, useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, G } from "react-native-svg";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { IconArt } from "../Icon/Icon";
import { MAX_ICON_SCALE, svgId } from "../Icon/Icon.styles";
import { GradientDef } from "../TokenGradient/TokenGradient";
import {
  createStyles,
  RING_OPACITY,
  STAMP_GLYPH_SCALE,
  STAMP_GLYPH_STROKE,
  STAMP_RING,
  sealPaper,
  stampGlyphSize,
  TONE_INK,
} from "./IconTile.styles";
import type { IconTileSize, IconTileTone } from "./IconTile.styles";

export interface IconTileProps {
  /** The glyph, drawn in its solid form (a direction glyph keeps its line shape). */
  name: IconName;
  /** The area's tone: `apricot` for debt (never rose), `teal` for the mortgage. */
  tone: IconTileTone;
  /** Points square. Defaults to 40, web's W1 default. */
  size?: IconTileSize;
  /**
   * Grows with the phone's text size (default). Off where the words beside it need the width more
   * than the tile needs the size: an account row at large text keeps its 40 point tile (web's tile
   * is a fixed size at every text size).
   */
  growWithText?: boolean;
  testID?: string;
}

/**
 * The full stamp (spec 3.2, round four; web's W1 `IconTile`): a round paper seal lit from 40%
 * across and 30% down, a pressed ring in the area's ink, and the glyph's solid form in that ink. Rings at every
 * size (ruling 4). Always decorative: the heading or row beside it says what it is, so it is hidden
 * from screen readers. It grows with the phone's text size, up to `MAX_ICON_SCALE`, as `Icon` does.
 */
export function IconTile({ name, tone, size = 40, growWithText = true, testID }: IconTileProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const paperId = svgId(useId(), "stamp-paper");
  const textScale = useTextScale();
  const scale = growWithText ? Math.min(Math.max(textScale, 1), MAX_ICON_SCALE) : 1;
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
          <GradientDef id={paperId} gradient={sealPaper(theme.gradients.stampDisc)} />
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
        <G transform={`translate(${inset} ${inset}) scale(${glyph / 24})`}>
          <IconArt name={name} ink={ink} lineWidth={STAMP_GLYPH_STROKE} />
        </G>
      </Svg>
    </View>
  );
}
