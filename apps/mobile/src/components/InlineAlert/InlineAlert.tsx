import { useEffect, useMemo } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./InlineAlert.styles";
import type { InlineAlertTone } from "./InlineAlert.styles";

export interface InlineAlertProps {
  /** What happened and what to do next, in one or two plain sentences. */
  message: string;
  /** Defaults to `danger`. */
  tone?: InlineAlertTone;
  /**
   * Read the message out on iOS when it appears or changes (default true). Off only where the
   * caller already reads it out on both platforms, so it is never said twice.
   */
  announce?: boolean;
  testID?: string;
}

/**
 * A message in the flow of the screen, read out by screen readers when it appears: Android through
 * the live region, iOS (where a live region is not read) through an announcement, as web's
 * role="alert". Not a toast: it stays until the next action, so nobody has to catch it in time.
 */
export function InlineAlert({
  message,
  tone = "danger",
  announce = true,
  testID,
}: InlineAlertProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  useEffect(() => {
    if (announce && message && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [announce, message]);
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.base, styles[tone]]}
      testID={testID}
    >
      <Text color={tone === "danger" ? "danger" : "primary"}>{message}</Text>
    </View>
  );
}
