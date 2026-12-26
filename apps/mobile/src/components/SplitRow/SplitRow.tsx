import { useMemo } from "react";
import { Platform, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import type { ButtonVariant } from "../Button/Button.styles";
import { pressedStyle } from "../Button/Button.styles";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./SplitRow.styles";

export interface SplitRowProps {
  /** "Dinner", "You pay Priya", a group's name. */
  label: string;
  /** Under the label: "19 Dec 2026, paid by Priya". */
  detail?: string;
  /** The figure, already written in the group's currency, or a word ("Settled"). */
  figure?: string;
  /** Under the figure: "Your part £25.00". */
  figureDetail?: string;
  /** Opens what the row is about. The words and figure are then one button. */
  onPress?: () => void;
  /** What a screen reader hears after the row, saying what a press does. */
  accessibilityHint?: string;
  /** One thing to do with the row, as a button under it. */
  action?: {
    label: string;
    /** Says which row it is for ("Mark as paid: You pay Priya"). */
    accessibilityLabel: string;
    variant?: ButtonVariant;
    pending?: boolean;
    onPress: () => void;
  };
  /** Every row but the first of a card: a line above it. */
  divided?: boolean;
  /** The row's; its button is `<testID>-action`. */
  testID?: string;
}

/**
 * One line of a Split costs or Business list: a group, a cost, a person, a payment or a change. Its words and
 * figure are one thing for a screen reader. The button of a row that also opens something is under
 * it, never inside it.
 */
export function SplitRow({
  label,
  detail,
  figure,
  figureDetail,
  onPress,
  accessibilityHint,
  action,
  divided = false,
  testID,
}: SplitRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const spoken = [label, detail, figure, figureDetail].filter(Boolean).join(", ");
  const edge = divided ? styles.divided : null;
  const line = (
    <>
      <View
        key={stacked ? "stacked" : "beside"}
        style={stacked ? styles.wordsStacked : styles.words}
      >
        <Text wholeWords>{label}</Text>
        {detail ? (
          <Text textStyle="body.sm" color="onCardSecondary" style={styles.figure}>
            {detail}
          </Text>
        ) : null}
      </View>
      {figure ? (
        <View style={stacked ? styles.endStacked : styles.end}>
          <Text tabular>{figure}</Text>
          {figureDetail ? (
            <Text textStyle="body.sm" color="onCardSecondary" tabular>
              {figureDetail}
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );
  const lineStyle = [styles.line, stacked ? styles.lineStacked : null];
  const button = action ? (
    <Button
      label={action.label}
      accessibilityLabel={action.accessibilityLabel}
      variant={action.variant ?? "outline"}
      size="sm"
      pending={action.pending}
      style={styles.action}
      testID={testID ? `${testID}-action` : undefined}
      onPress={action.onPress}
    />
  ) : null;
  if (onPress) {
    const row = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={accessibilityHint}
        android_ripple={{ color: theme.colors["surface.subtle"] }}
        testID={testID}
        style={({ pressed }) => [
          styles.base,
          edge,
          button ? styles.overAction : null,
          pressedStyle(pressed, Platform.OS),
        ]}
        onPress={onPress}
      >
        <View style={styles.line}>
          <View style={[styles.words, ...lineStyle]}>{line}</View>
          <Icon name="chevron-right" size="sm" />
        </View>
      </Pressable>
    );
    return button ? (
      <View>
        {row}
        <View style={styles.underRow}>{button}</View>
      </View>
    ) : (
      row
    );
  }
  return (
    <View style={[styles.base, edge]}>
      <View accessible accessibilityLabel={spoken} style={lineStyle} testID={testID}>
        {line}
      </View>
      {button}
    </View>
  );
}
