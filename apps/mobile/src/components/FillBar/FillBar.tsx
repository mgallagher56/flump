import { useMemo } from "react";
import { Animated, View } from "react-native";
import { useFill } from "../../theme/entrance";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./FillBar.styles";
import type { FillBarSize } from "./FillBar.styles";

export interface FillBarProps {
  /** How full, 0 to 100. Kept inside that range. */
  percent: number;
  size?: FillBarSize;
  /**
   * The bar's name and what is read for its value. Left out where words beside the bar already say
   * it: the bar is then hidden from screen readers.
   */
  spoken?: { label: string; value?: string };
  testID?: string;
}

/**
 * A bar filled to a share, as web's `ProgressBar`. When the share changes the bar fills to its new
 * value once (STYLE-GUIDE 11.1, "Progress fills"); it is drawn still on first view and with
 * reduced motion.
 */
export function FillBar({ percent, size = "md", spoken, testID = "fill-bar" }: FillBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme, size), [theme, size]);
  const shown = Math.max(0, Math.min(100, percent));
  const fill = useFill(shown / 100);
  const access = spoken
    ? {
        accessible: true,
        accessibilityRole: "progressbar" as const,
        accessibilityLabel: spoken.label,
        accessibilityValue: { min: 0, max: 100, now: shown, text: spoken.value },
      }
    : {
        accessibilityElementsHidden: true,
        importantForAccessibility: "no-hide-descendants" as const,
      };
  return (
    <View {...access} style={styles.track} testID={testID}>
      <Animated.View
        style={[styles.fill, { transform: [{ scaleX: fill }] }]}
        testID={`${testID}-fill`}
      />
    </View>
  );
}
