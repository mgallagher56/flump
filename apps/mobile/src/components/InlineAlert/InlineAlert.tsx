import { useEffect, useMemo } from "react";
import type { ComponentRef, Ref } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { problemHaptic } from "../../device/haptics";
import { useExample } from "../../navigation/exampleMode";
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
  /**
   * The error tap a problem gives (default true). Off where the person did nothing that failed just
   * now: a read that failed as the page opened, a line that comes and goes while they type, or a
   * notice beside a saved message, which has its own tap.
   */
  haptic?: boolean;
  testID?: string;
  /**
   * For a message that takes the place of the control just pressed: the caller moves the screen
   * reader's focus here, which reads it out, so it goes with `announce={false}`.
   */
  ref?: Ref<ComponentRef<typeof View>>;
}

/**
 * A message in the flow of the screen, read out by screen readers when it appears: Android through
 * the live region, iOS (where a live region is not read) through an announcement, as web's
 * role="alert". A problem also gives the phone's error tap (CROSS-PLATFORM section 5). Not a toast: it stays until the next action, so nobody has to catch it in time.
 *
 * In an example the only thing that fails is a save, and the notice has already said why
 * (`ExampleShell`), so a problem is not said again here with "Try again".
 */
export function InlineAlert({ tone = "danger", ...props }: InlineAlertProps) {
  const example = useExample();
  return example && tone === "danger" ? null : <Message tone={tone} {...props} />;
}

function Message({
  message,
  tone,
  announce = true,
  haptic = true,
  testID,
  ref,
}: InlineAlertProps & { tone: InlineAlertTone }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  useEffect(() => {
    if (announce && message && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [announce, message]);
  useEffect(() => {
    if (haptic && tone === "danger" && message) {
      problemHaptic();
    }
  }, [haptic, tone, message]);
  return (
    <View
      ref={ref}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion={announce ? "polite" : "none"}
      style={[styles.base, styles[tone]]}
      testID={testID}
    >
      <Text tabular color={tone === "danger" ? "danger" : "primary"}>
        {message}
      </Text>
    </View>
  );
}
