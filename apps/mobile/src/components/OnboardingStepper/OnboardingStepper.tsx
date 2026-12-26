import { STEP_ACTIONS, STEPPER } from "@flump/copy/onboarding";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./OnboardingStepper.styles";

export interface OnboardingStepperProps {
  /** The step names, in order (`STEP_LABELS`). */
  labels: ReadonlyArray<string>;
  /** The current step, counting from 1. */
  current: number;
  /** The step before, or out of set-up from the first. */
  onBack?: () => void;
  /** While a save is on its way. */
  busy?: boolean;
  /** The way out at the end of the bar (Save and exit). */
  children?: ReactNode;
  testID?: string;
}

/**
 * The bar over each set-up step, in the page header's place: Back, a segment for each step filled up
 * to the current one whether those steps were finished or skipped (P56), "Step 2 of 4", and the way
 * out. The segments are drawn only: the words say it, with the step's name for a screen reader.
 */
export function OnboardingStepper({
  labels,
  current,
  onBack,
  busy = false,
  children,
  testID = "onboarding-stepper",
}: OnboardingStepperProps) {
  const theme = useTheme();
  const textScale = useTextScale();
  const styles = useMemo(() => createStyles(theme, textScale), [theme, textScale]);
  const total = labels.length;
  const index = Math.min(Math.max(Math.round(current), 1), Math.max(total, 1)) - 1;
  return (
    <View style={styles.bar} testID={testID}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={STEP_ACTIONS.back}
          disabled={busy}
          style={styles.back}
          onPress={onBack}
          testID="onboarding-back"
        >
          <Icon name="chevron-left" />
        </Pressable>
      ) : null}
      {total === 0 ? (
        <View style={styles.progress} />
      ) : (
        <View
          style={styles.progress}
          accessible
          accessibilityLabel={`${STEPPER.label}. ${STEPPER.stepOf(index + 1, total)}: ${labels[index] ?? ""}`}
        >
          <View
            style={styles.segments}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID={`${testID}-segments`}
          >
            {labels.map((label, i) => (
              <View
                key={label}
                style={[styles.segment, i <= index ? styles.filled : null]}
                testID={`${testID}-segment-${i <= index ? "filled" : "empty"}`}
              />
            ))}
          </View>
          <Text textStyle="label.sm" color="secondary" tabular>
            {STEPPER.stepOf(index + 1, total)}
          </Text>
        </View>
      )}
      {children}
    </View>
  );
}
