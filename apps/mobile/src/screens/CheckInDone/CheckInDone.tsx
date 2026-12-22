import type { CheckInMonth, CheckInSummary } from "@flump/finance-engine/check-in";
import { useEffect, useMemo } from "react";
import { AccessibilityInfo, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Money, spokenPounds } from "../../components/Money/Money";
import { PictureScene } from "../../components/PictureScene/PictureScene";
import { Screen } from "../../components/Screen/Screen";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Text } from "../../components/Text/Text";
import {
  CHECK_IN,
  changeText,
  checkedInText,
  monthInBrief,
  netWorthChangeText,
} from "../../copy/checkIn";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./CheckInDone.styles";

export interface CheckInDoneProps {
  month: CheckInMonth;
  /** The engine's `buildCheckInSummary`, as web's summary reads it. */
  summary: CheckInSummary;
  onDone: () => void;
  /** Back to the cards to correct one. */
  onChangeBalance: () => void;
  /** The answers are saved on this phone and not sent yet (offline, 11 December 2026). */
  waiting?: boolean;
}

/**
 * The end of the check-in, as web's `CheckInSummary`: "November is checked in." (the action, never
 * the amount), the month in brief, what the person changed (old figure to new), and net worth
 * against last month in the same sentence whichever way it moved. Whole pounds; no verdict.
 * The approved finished layout (W4, A10): the month in brief on a paper slip, net worth on a mint
 * card, and the two actions on one line (Change a balance quiet, Done the primary), wrapping at
 * large text.
 */
export function CheckInDone({
  month,
  summary,
  onDone,
  onChangeBalance,
  waiting = false,
}: CheckInDoneProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const heading = checkedInText(month);
  const brief = monthInBrief(month, summary);
  const changeLine = netWorthChangeText(summary.change, summary.previousMonth);
  // Said with the heading, so "checked in" is never heard without "not sent yet" beside it.
  const announced = waiting ? `${heading} ${OFFLINE_EDITS.checkInWaiting}` : heading;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(announced);
  }, [announced]);

  return (
    <Screen edges={["bottom", "left", "right"]} testID="check-in-summary">
      {/* Web's finished picture above the heading (CheckInSummary, A11). */}
      <PictureScene scene="check-in-done" settleOnce="check-in-done" testID="check-in-done-scene" />
      <Text accessibilityRole="header" textStyle="heading.md">
        {heading}
      </Text>
      {waiting ? (
        <InlineAlert
          tone="info"
          message={OFFLINE_EDITS.checkInWaiting}
          testID="check-in-done-waiting"
        />
      ) : null}

      {brief ? (
        <View style={styles.slip} testID="check-in-brief">
          <Text accessibilityRole="header" textStyle="heading.sm">
            {brief.heading}
          </Text>
          <Text tabular>{brief.facts.join(" ")}</Text>
        </View>
      ) : null}

      {summary.changed.length > 0 ? (
        <View style={styles.block}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {CHECK_IN.whatChanged}
          </Text>
          {summary.changed.map((c) => (
            <View key={c.accountId} style={styles.row} accessible>
              <Text>{c.name}</Text>
              <View style={styles.figure}>
                {c.calculated ? <StatusBadge label={CHECK_IN.calculated} /> : null}
                <Text tabular>{changeText(c.previous, c.value)}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {summary.netWorth !== null ? (
        <View
          accessible
          accessibilityLabel={[CHECK_IN.netWorth, spokenPounds(summary.netWorth), changeLine]
            .filter(Boolean)
            .join(", ")}
          style={styles.mint}
          testID="check-in-net-worth"
        >
          <Text textStyle="label.md">{CHECK_IN.netWorth}</Text>
          <Money value={summary.netWorth} size="kpi" testID="check-in-net-worth-figure" />
          {changeLine ? (
            <Text textStyle="body.sm" tabular>
              {changeLine}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions} testID="check-in-actions">
        <Button
          label={CHECK_IN.changeBalance}
          variant="link"
          testID="check-in-change-balance"
          onPress={onChangeBalance}
        />
        <Button label={CHECK_IN.done} testID="check-in-done" onPress={onDone} />
      </View>
    </Screen>
  );
}
