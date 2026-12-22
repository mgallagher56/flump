import { LIVE_SUMMARY } from "@flump/copy/onboarding";
import type { OnboardingSummary } from "@flump/finance-engine/onboarding";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Money } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./OnboardingLiveSummary.styles";

export interface OnboardingLiveSummaryProps {
  /** The engine's live figures (`deriveOnboardingSummary`). */
  summary: Pick<
    OnboardingSummary,
    "hasIncome" | "monthlyTakeHome" | "takeHomeNote" | "takeHomeRefusal" | "takeHomeTyped"
  >;
  /** A salary is being taxed with no region chosen yet: the engine's rates are assumed. */
  assumingRegion: boolean;
  testID?: string;
}

/**
 * Web's `LiveSummaryBar`: the one live figure under each step, the monthly take-home from what has
 * been entered so far. A note says why it moved and when a region is assumed. Unknown reads "Not
 * set", never £0; a refused figure (the year's rates not published) is one quiet line instead.
 */
export function OnboardingLiveSummary({
  summary,
  assumingRegion,
  testID = "onboarding-live-summary",
}: OnboardingLiveSummaryProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const refused = summary.hasIncome && summary.takeHomeRefusal;
  return (
    <View style={styles.base} testID={testID}>
      <Text textStyle="label.md" color="secondary">
        {summary.takeHomeTyped ? LIVE_SUMMARY.typedLabel : LIVE_SUMMARY.estimateLabel}
      </Text>
      {refused ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-refusal`}>
          {summary.takeHomeRefusal}
        </Text>
      ) : summary.hasIncome ? (
        <Money value={summary.monthlyTakeHome} size="md" testID={`${testID}-figure`} />
      ) : (
        <Text textStyle="body.md" color="muted" testID={`${testID}-figure`}>
          {LIVE_SUMMARY.notSet}
        </Text>
      )}
      {assumingRegion && summary.hasIncome && !refused ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-assumption`}>
          {LIVE_SUMMARY.regionAssumption}
        </Text>
      ) : null}
      {summary.hasIncome && summary.takeHomeNote && !refused ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-note`}>
          {summary.takeHomeNote}
        </Text>
      ) : null}
    </View>
  );
}
