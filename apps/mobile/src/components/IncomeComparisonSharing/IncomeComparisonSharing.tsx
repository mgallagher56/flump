import { HOUSEHOLD_INCOME_COMPARISON, HOUSEHOLD_SHARING } from "@flump/copy/household";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./IncomeComparisonSharing.styles";

export interface IncomeComparisonSharingProps {
  /** The person's own saved choice. Never the other member's. */
  shares: boolean;
  onShareChange: (shares: boolean) => void;
  /** The choice is being saved. */
  pending?: boolean;
  /** The last save failed: the saved choice stands. */
  failed?: boolean;
  /** Switched on, and Flump has no answer to show. It never says why, or whose side it is on. */
  noAnswer?: boolean;
  testID?: string;
}

/**
 * The person's own "Compare my income for the Child Benefit charge" (E34 C6), web's Settings switch
 * in web's words. It sits in the pay rise calculator, where its answer shows, as the phone has no
 * Settings household tab. Off by default, and what the other member can learn is said before it is
 * switched on.
 */
export function IncomeComparisonSharing({
  shares,
  onShareChange,
  pending = false,
  failed = false,
  noAnswer = false,
  testID = "income-comparison-sharing",
}: IncomeComparisonSharingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <Switch
        label={HOUSEHOLD_INCOME_COMPARISON.label}
        hint={HOUSEHOLD_INCOME_COMPARISON.hint}
        value={shares}
        busy={pending}
        onValueChange={onShareChange}
        testID={`${testID}-switch`}
      />
      {failed ? (
        <Text
          textStyle="body.sm"
          color="danger"
          accessibilityLiveRegion="polite"
          testID={`${testID}-error`}
        >
          {HOUSEHOLD_SHARING.failed}
        </Text>
      ) : null}
      {shares && noAnswer ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-no-answer`}>
          {HOUSEHOLD_INCOME_COMPARISON.noAnswer}
        </Text>
      ) : null}
    </View>
  );
}
