import { HOUSEHOLD_INCOME_COMPARISON, HOUSEHOLD_SHARING } from "@flump/copy/household";
import { useMemo } from "react";
import { View } from "react-native";
import type { SharingFailure } from "../../data/household";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Switch } from "../Switch/Switch";
import { createStyles } from "./IncomeComparisonSharing.styles";

export interface IncomeComparisonSharingProps {
  /** The person's own saved choice. Never the other member's. */
  shares: boolean;
  onShareChange: (shares: boolean) => void;
  /** The choice is being saved. */
  pending?: boolean;
  /** The last save failed: the saved choice stands, or Flump could not check whether it does. */
  failed?: SharingFailure | null;
  testID?: string;
}

/**
 * The person's own "Compare my income for the Child Benefit charge" (E34 C6), web's Settings switch
 * in web's words, with who and which income it is about, as nothing around it says so here. It sits
 * in the pay rise calculator, where its answer shows, as the phone's Settings, Household page has no sharing switches.
 * Off by default, and what the other member can learn is said before it is switched on. With no
 * answer it says nothing, as web: a line would point at the other member.
 */
export function IncomeComparisonSharing({
  shares,
  onShareChange,
  pending = false,
  failed = null,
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
        <InlineAlert message={HOUSEHOLD_SHARING[failed]} testID={`${testID}-error`} />
      ) : null}
    </View>
  );
}
