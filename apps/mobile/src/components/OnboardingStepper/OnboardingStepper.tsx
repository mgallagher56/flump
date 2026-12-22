import { STEPPER } from "@flump/copy/onboarding";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./OnboardingStepper.styles";

export interface OnboardingStepperProps {
  /** The step names, in order (the engine's `STEPPER_LABELS`). */
  labels: ReadonlyArray<string>;
  /** The current step, counting from 1. */
  current: number;
  testID?: string;
}

/**
 * Web's `Stepper` as a phone shows it (its compact summary): "Step 2 of 4", the step's name, and a
 * bar with one segment per step, filled up to the current one whether those steps were finished or
 * skipped (P56); the review then says which were skipped. The bar is drawn only: the words say it.
 */
export function OnboardingStepper({
  labels,
  current,
  testID = "onboarding-stepper",
}: OnboardingStepperProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const total = labels.length;
  const index = Math.min(Math.max(Math.round(current), 1), Math.max(total, 1)) - 1;
  return (
    <View style={styles.base} testID={testID}>
      <View
        accessible
        accessibilityLabel={`${STEPPER.label}. ${STEPPER.stepOf(index + 1, total)}: ${labels[index] ?? ""}`}
      >
        <Text textStyle="label.sm" color="secondary" tabular>
          {STEPPER.stepOf(index + 1, total)}
        </Text>
        <Text textStyle="heading.sm">{labels[index]}</Text>
      </View>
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
    </View>
  );
}
