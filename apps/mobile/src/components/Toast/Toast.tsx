import { useEffect, useMemo } from "react";
import { AccessibilityInfo, View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { savedHaptic } from "../../device/haptics";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./Toast.styles";

export type ToastTone = "done" | "notice";

export interface ToastProps {
  /** What just happened, in one plain sentence. `null` shows nothing. */
  message: string | null;
  /** `inline` sits in the flow of the screen; `overlay` adds elevation for `Screen`'s `overlay` slot. */
  placement?: "inline" | "overlay";
  /**
   * `done` (default) is green, with the success tap. `notice` for something that was not done or
   * happened elsewhere. An edit kept until the phone is back online is always a notice.
   */
  tone?: ToastTone;
  testID?: string;
}

/**
 * A quiet status message, green as web's saved states are: no timer, no motion. `inline` (default) sits in the flow of the screen;
 * `overlay` floats via `Screen`'s `overlay` prop without shifting content. It is read out once when
 * a new message arrives, by an announcement on both platforms: a live region would make Android say
 * it twice, and one on a view that has only just appeared is not reliably read. A success also gives
 * the phone's light success tap (CROSS-PLATFORM section 5).
 */
export function Toast({ message, placement = "inline", tone = "done", testID }: ToastProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const shown = message === OFFLINE_EDITS.kept ? "notice" : tone;

  useEffect(() => {
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
      if (shown === "done") {
        savedHaptic();
      }
    }
  }, [message, shown]);

  if (!message) {
    return null;
  }
  return (
    <View
      accessible
      // React Native has no "status" role on native; "summary" is the nearest it accepts.
      accessibilityRole="summary"
      style={[styles.base, styles[shown], placement === "overlay" ? styles.overlay : null]}
      testID={testID}
    >
      <Text>{message}</Text>
    </View>
  );
}
