import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { MOTION } from "../../copy/settings";
import { useTheme } from "../../theme/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { ICON_SIZES, ICON_STROKE, MAX_ICON_SCALE } from "../Icon/Icon.styles";
import { Pressable } from "../Pressable";
import { createStyles } from "./PauseMotionButton.styles";

export interface PauseMotionButtonProps {
  /** The lasting Reduce motion choice: on while the orbs are paused. */
  paused: boolean;
  /** Called with the new choice when pressed. */
  onChange: (paused: boolean) => void;
  testID?: string;
}

/**
 * Pause and Play on lucide's 24 grid, drawn here because the app's glyph set (`iconShapes.ts`) has
 * neither yet. The stamp glyph work (M3) can move them into the set.
 */
function Glyph({ paused, color }: { paused: boolean; color: string }) {
  const side = Math.round(ICON_SIZES.md * Math.min(Math.max(useTextScale(), 1), MAX_ICON_SCALE));
  return (
    <View
      style={{ width: side, height: side }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={paused ? "pause-motion-play" : "pause-motion-pause"}
    >
      <Svg
        width={side}
        height={side}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={ICON_STROKE.plain}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {paused ? (
          <Path d="M6 3 L20 12 L6 21 Z" />
        ) : (
          <>
            <Rect x={14} y={4} width={4} height={16} rx={1} />
            <Rect x={6} y={4} width={4} height={16} rx={1} />
          </>
        )}
      </Svg>
    </View>
  );
}

/**
 * Stops the page header orbs' drift (A4, G6; web's `PauseMotionButton`, WCAG 2.2.2): a toggle
 * named "Pause motion" whose state says whether motion is paused, showing Pause while the orbs move
 * and Play while they rest. It writes the same lasting choice as Settings' Reduce motion. The header
 * shows it only where orbs move and the phone has not already asked for reduced motion.
 */
export function PauseMotionButton({
  paused,
  onChange,
  testID = "header-pause-motion",
}: PauseMotionButtonProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Pressable
      accessibilityRole="togglebutton"
      accessibilityLabel={MOTION.pause}
      accessibilityState={{ checked: paused }}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        paused ? styles.on : null,
        pressed ? styles.pressed : null,
      ]}
      onPress={() => onChange(!paused)}
    >
      <Glyph paused={paused} color={theme.colors.primary} />
    </Pressable>
  );
}
