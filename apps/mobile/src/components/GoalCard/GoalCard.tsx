import { changeGoalLabel, GOALS, openGoalAccount, removeGoalLabel } from "@flump/copy/savingsGoals";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import { createStyles } from "./GoalCard.styles";

export interface GoalCardProps {
  /** What the goal is for, or "Goal" (the engine's `goalTitle`). */
  title: string;
  /** "£2,000 of £3,000 saved.", or null without an amount (the engine's `goalProgressText`). */
  progress: string | null;
  /** How much of the amount is saved, 0 to 100, or null without an amount. Draws the bar. */
  percent: number | null;
  /** The estimate, the date set and savings after spending, in the engine's words. */
  lines: ReadonlyArray<string>;
  /** The Savings screen names the goal's account, opening it; the account screen does not. */
  accountName?: string;
  onOpenAccount?: () => void;
  /** Left out offline: both write. */
  onChange?: () => void;
  onRemove?: () => void;
  /** The buttons' words: "Change" and "Remove", or web's "Change goal" for an old goal. */
  changeLabel?: string;
  removeLabel?: string;
  /** A save or remove is running. */
  disabled?: boolean;
  /** Defaults to "goal-card". */
  testID?: string;
}

/**
 * One savings goal (owner, 10 Dec 2026), as web's `GoalCard`: the account it is in, the goal's
 * name with its bar and how much is saved, an estimate of how long the rest could take and what
 * spending it would leave. Facts only: no nudge, and nothing changes for a passed date (E35 N3).
 */
export function GoalCard({
  title,
  progress,
  percent,
  lines,
  accountName,
  onOpenAccount,
  onChange,
  onRemove,
  changeLabel = GOALS.change,
  removeLabel = GOALS.remove,
  disabled = false,
  testID = "goal-card",
}: GoalCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const shown = percent === null ? null : Math.max(0, Math.min(100, percent));
  return (
    <Card variant="glass" style={styles.base} testID={testID}>
      {accountName ? (
        onOpenAccount ? (
          <Button
            label={accountName}
            accessibilityLabel={openGoalAccount(accountName)}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID={`${testID}-account`}
            onPress={onOpenAccount}
          />
        ) : (
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-account`}>
            {accountName}
          </Text>
        )
      ) : null}
      <View style={styles.header}>
        <Text textStyle="heading.sm" testID={`${testID}-title`}>
          {title}
        </Text>
        {progress !== null ? (
          <Text tabular testID={`${testID}-progress`}>
            {progress}
          </Text>
        ) : null}
        {shown !== null ? (
          // The bar is named by the goal and read with the saved line, so each bar is told apart.
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={title}
            accessibilityValue={{ min: 0, max: 100, now: shown, text: progress ?? undefined }}
            style={styles.track}
            testID={`${testID}-bar`}
          >
            <View style={[styles.fill, { flex: shown }]} />
            <View style={{ flex: 100 - shown }} />
          </View>
        ) : null}
      </View>
      <View style={styles.lines}>
        {lines.map((line) => (
          <Text key={line} color="secondary" tabular>
            {line}
          </Text>
        ))}
      </View>
      {onChange || onRemove ? (
        <View style={styles.actions}>
          {onChange ? (
            <Button
              label={changeLabel}
              accessibilityLabel={changeGoalLabel(title)}
              variant="outline"
              size="sm"
              disabled={disabled}
              testID={`${testID}-change`}
              onPress={onChange}
            />
          ) : null}
          {onRemove ? (
            <Button
              label={removeLabel}
              accessibilityLabel={removeGoalLabel(title)}
              variant="ghost"
              size="sm"
              disabled={disabled}
              testID={`${testID}-remove`}
              onPress={onRemove}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
