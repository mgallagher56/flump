import { useMemo } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider";
import { Icon } from "../Icon";
import {
  createStyles,
  GLYPH_COLOR,
  glyphSize,
  type IconTileSize,
  type IconTileTone,
} from "./IconTile.styles";

export interface IconTileProps {
  /** The glyph, one of the app's lucide shapes. */
  name: IconName;
  /** The domain tone: `apricot` for debt (never red), `teal` for the mortgage. */
  tone: IconTileTone;
  /** Points square. Defaults to 40, web's W1 default. */
  size?: IconTileSize;
  testID?: string;
}

/**
 * A domain glyph on its tint, as web's W1 `IconTile` (E12 S11): the redesign's API, drawn today as
 * a circle on the tint token with the glyph in the domain colour. Always decorative: the heading or
 * row beside it says what it is, so it is hidden from screen readers.
 */
export function IconTile({ name, tone, size = 40, testID }: IconTileProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View
      testID={testID}
      style={[styles.base, styles[tone], { width: size, height: size }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={name} size={glyphSize(size)} color={GLYPH_COLOR[tone]} />
    </View>
  );
}
