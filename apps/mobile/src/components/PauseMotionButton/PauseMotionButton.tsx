import { MOTION } from "@flump/copy/settings";
import { useMemo } from "react";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { createStyles } from "./PauseMotionButton.styles";

export interface PauseMotionButtonProps {
  /** The lasting Reduce motion choice: on while the orbs are paused. */
  paused: boolean;
  /** Called with the new choice when pressed. */
  onChange: (paused: boolean) => void;
  testID?: string;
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
      {/* The stamp set's Pause and Play (M3), in the teal web's button uses. */}
      <Icon
        name={paused ? "play" : "pause"}
        color="accent"
        testID={paused ? "pause-motion-play" : "pause-motion-pause"}
      />
    </Pressable>
  );
}
